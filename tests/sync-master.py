"""PS-CFO F1.1. Dry run by default. Only a director's user session may publish.
Python 3 + openpyxl. Explicit publication requires --publish --approved-sha256 HASH
and SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_ACCESS_TOKEN in the environment.
Hash must come from the approved file. Never supply a service key.
"""
import argparse, base64, datetime, hashlib, io, json, os, re, sys
from decimal import Decimal
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from openpyxl import load_workbook
from openpyxl.utils.cell import range_boundaries

def require(ok, reason):
    if not ok:
        raise ValueError(reason)

def read_master(data):
    wb=load_workbook(io.BytesIO(data), keep_links=False)
    ws=wb['Obligaciones']
    version=wb['Instrucciones']['B19'].value
    require(version=='F1.1','Unexpected schema')
    table=ws.tables['PSObligaciones']
    left,top,right,last=range_boundaries(table.ref)
    require((left,top,right)==(1,5,21),'Unexpected table')
    require([ws.cell(top,c).value for c in [2,16,17,18,19,20,21]]==
            ['Concepto u obligación','obligation_id','revision','overdue_usd','active_project','sync_status','scope'],'Unexpected headers')
    ids=set()
    rows=[]
    for n in range(top+1,last+1):
        cells=[ws.cell(n,c) for c in (2,16,17,18,19,20,21)]
        label,oid,rev,overdue,project,status,entity=[c.value for c in cells]
        msg=f'Invalid or incomplete record at row {n}'
        if all(c.value in (None,'') for c in cells):
            continue
        require(not any(c.data_type in ('f','e') for c in cells), msg)
        require(isinstance(oid,str) and re.fullmatch(r'PS-OBL-[0-9]{4,12}',oid) and oid not in ids,msg)
        ids.add(oid)
        require(type(rev) is int and 0<rev<=2147483647 and status in ('Aprobado','Pendiente','Excluir'),msg)
        if status!='Aprobado':
            continue
        require(isinstance(label,str) and 0<len(label.strip())<=256,msg)
        require(entity in ('Proven','Ana','Juliana','Hogar','Miguel','Independiente'),msg)
        require(project in (None,'Sí','No'),msg)
        if overdue is not None:
            require(type(overdue) in (float,int) and 0<=overdue<10**12 and Decimal(str(overdue)).as_tuple().exponent>=-2,msg)
            overdue=float(overdue)
        row=dict(obligation_id=oid,revision=rev,concept=label.strip(),entity=entity,overdue=overdue,
                 active_project=None if project is None else project=='Sí',source_version=version)
        row['source_hash']=hashlib.sha256(json.dumps(row,sort_keys=True,separators=(',',':')).encode()).hexdigest()
        rows.append(row)
    return rows,len(ids)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def request(path,body=None):
    url=os.environ['SUPABASE_URL'].rstrip('/')
    require(re.fullmatch(r'https://[a-z0-9-]+\.supabase\.co',url),'Invalid project URL')
    key=os.environ['SUPABASE_ANON_KEY']
    token=os.environ['SUPABASE_ACCESS_TOKEN']
    def role(jwt):
        return json.loads(base64.urlsafe_b64decode(jwt.split('.')[1]+'===')).get('role')
    require((key.startswith('sb_publishable_') or role(key)=='anon') and role(token)=='authenticated','User session required')
    req=Request(url+'/rest/v1/'+path,headers={'apikey':key,'Authorization':'Bearer '+token,'Content-Type':'application/json'},
                data=None if body is None else json.dumps(body).encode())
    with build_opener(NoRedirect).open(req,timeout=30) as res:
        data=res.read()
        return json.loads(data) if data else None

def sync(rows,api=request):
    require(rows,'No approved records')
    api('rpc/ps_fin_sync',{'rows':rows})
    for i in range(0,len(rows),25):
        batch=rows[i:i+25]
        query='ps_fin_master?select='+','.join(batch[0])+'&or=('+','.join(
            f"and(obligation_id.eq.{r['obligation_id']},revision.eq.{r['revision']})" for r in batch)+')'
        actual=api(query)
        require(isinstance(actual,list) and len(actual)==len(batch) and all(r in actual for r in batch),
                'Readback mismatch after publication. Reconcile before retrying.')

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('file',type=Path)
    cli.add_argument('--publish',action='store_true')
    cli.add_argument('--approved-sha256')
    args=cli.parse_args()
    data=args.file.read_bytes()
    digest=hashlib.sha256(data).hexdigest()
    rows,n=read_master(data)
    if args.publish:
        require(args.approved_sha256==digest,'File not approved or changed')
        sync(rows)
    print(json.dumps(dict(utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),schema='F1.1',sha256=digest,
                          records=n,approved=len(rows),state='verified' if args.publish else 'dry-run')))

if __name__=='__main__':
    try:
        main()
    except HTTPError as exc:
        sys.exit(f'HTTP {exc.code}. Check permissions and reconcile any attempted publication.')
    except Exception as exc:
        sys.exit(f'{type(exc).__name__}. Verification incomplete. Check file, approval and session. Reconcile any attempted publication.')
