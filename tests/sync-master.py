"""PS-CFO F1.1. Dry run by default. Only a director's user session may publish.
Direct Sheets read via PROVEN_MASTER_SHEET_ID and short-lived GOOGLE_SHEETS_ACCESS_TOKEN.
Local XLSX is for backup validation only. Python 3 + openpyxl. Explicit publication requires --publish --approved-sha256 HASH
and SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_ACCESS_TOKEN in the environment.
Hash must come from the approved live Sheets snapshot. Never supply a service key.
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
    return validate_records([c.value for c in ws[5]],ws.iter_rows(min_row=6,max_row=last,max_col=21,values_only=True),version)

def validate_records(header,records,version):
    require([header[c-1] for c in [2,16,17,18,19,20,21]]==
            ['Concepto u obligación','obligation_id','revision','overdue_usd','active_project','sync_status','scope'],'Unexpected headers')
    ids=set()
    rows=[]
    for n,record in enumerate(records,6):
        cells=[record[c-1] for c in (2,16,17,18,19,20,21)]
        label,oid,rev,overdue,project,status,entity=cells
        msg=f'Invalid or incomplete record at row {n}'
        if all(c in (None,'') for c in cells):
            continue
        require(not any(isinstance(c,str) and c.startswith(('=','#')) for c in cells),msg)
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

def parse_sheet(doc, sheet_id):
    """Validate a Sheets batch. Keep pending rows out of the RPC."""
    require(doc['spreadsheetId']==sheet_id,'Unexpected master')
    ver,grid=doc['valueRanges']
    require(ver['values']==[['F1.1']],'Unexpected version')
    data=grid['values']
    header=data[0]
    require(len(header)==21 and header[0]=='#' and header[10]=='Estado','Unexpected columns')
    end,=[n for n,r in enumerate(data) if r and r[0]=='RESUMEN POR RESPONSABLE']
    require(end>1,'Missing records')
    records=[]
    for n,r in enumerate(data[1:end],6):
        if not any(v not in (None,'') for v in r):
            continue
        require(len(r)<=21 and len(r)>=20 and all(r[k] not in (None,'') for k in (1,15,16,19)),f'Incomplete row {n}')
        require(not any(isinstance(v,str) and v.startswith('=') for v in r),f'Formula in source row {n}')
        vals=[None if v=='' else v for v in r]+[None]*(21-len(r))
        if vals[19]=='Aprobado':
            require(vals[10] is not None and vals[14] is not None,'Missing status or owner')
            if vals[10] in ('En mora','Atrasado'):
                require(vals[17] is not None,'Missing overdue amount')
        records.append(vals)
    rows,n=validate_records(header,records,'F1.1')
    # Bind each revision to the complete row, even fields the RPC does not store.
    payload={r[15]:r for r in records}
    for row in rows:
        row['source_hash']=hashlib.sha256(json.dumps([sheet_id,header,payload[row['obligation_id']]],
            ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()).hexdigest()
    digest=hashlib.sha256(json.dumps([sheet_id,'F1.1',header,records],ensure_ascii=False,
                                    separators=(',',':'),allow_nan=False).encode()).hexdigest()
    return rows,n,digest

def live_sheet():
    from urllib.parse import urlencode
    sid=os.environ['PROVEN_MASTER_SHEET_ID']
    require(re.fullmatch(r'[A-Za-z0-9_-]{20,120}',sid),'Invalid spreadsheet ID')
    query=urlencode({'ranges':['Instrucciones!B19','Obligaciones!A5:U'],
                     'valueRenderOption':'FORMULA','majorDimension':'ROWS'},doseq=True)
    req=Request('https://sheets.googleapis.com/v4/spreadsheets/'+sid+'/values:batchGet?'+query,
                headers={'Authorization':'Bearer '+os.environ['GOOGLE_SHEETS_ACCESS_TOKEN']})
    with build_opener(NoRedirect).open(req,timeout=30) as res:
        return parse_sheet(json.load(res),sid)

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('file',type=Path,nargs='?')
    cli.add_argument('--publish',action='store_true')
    cli.add_argument('--approved-sha256')
    args=cli.parse_args()
    if args.file:
        require(not args.publish,'Backup publication disabled')
        data=args.file.read_bytes()
        digest=hashlib.sha256(data).hexdigest()
        rows,n=read_master(data)
    else:
        rows,n,digest=live_sheet()
    if args.publish:
        require(args.approved_sha256==digest,'File not approved or changed')
        require(live_sheet()==(rows,n,digest),'Master changed')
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
