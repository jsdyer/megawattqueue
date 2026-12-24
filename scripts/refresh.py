#!/usr/bin/env python3
"""Collect and verify comparable monthly Data Load records from AESO."""
import argparse
import calendar
import datetime as dt
import hashlib
import io
import json
import math
from pathlib import Path
import re
import ssl
import os
import time
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT/'sources.json').read_text())
DEST = ROOT/'web/queue.json'
DATE = dt.datetime.now(dt.timezone.utc).date().isoformat()
MONTHS = {x.lower():n for n,x in enumerate(calendar.month_name) if x}
FIELDS = ['Status','Project Name','Planning Area','Cluster','Project Type','MW Type',
          'Stage','CA Modelled','Inclusion','Applied On'] + [
          f'EN{i} {key}' for i in range(1,4) for key in ('STS MW','DTS MW','ISD')]

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

class Catalog(HTMLParser):
    def __init__(self):
        super().__init__()
        self.books = {}
        self.current = False
        self.contracts = {}
        self.item = None

    def handle_starttag(self,tag,attrs):
        if tag == 'li':
            self.item = ''
        if tag != 'a':
            return
        href = dict(attrs).get('href') or ''
        match = re.search(r'/([A-Za-z]+)-(20\d\d)-Project-List(?:-v?\d+)?\.xlsx$',href,re.I)
        if not match or match[1].lower() not in MONTHS:
            return
        month = f'{match[2]}-{MONTHS[match[1].lower()]:02d}'
        url = urljoin(CONFIG['list'],href)
        require(url.startswith(('https://www.aeso.ca/assets/', 'https://aeso.ca/assets/')),url)
        require(month not in self.books or self.books[month]==url,'Two files for '+month)
        self.books[month]=url
        self.current = month if not self.current else self.current

    def handle_data(self,txt):
        if self.item is not None:
            self.item += txt

    def handle_endtag(self,tag):
        if tag=='li' and self.item is not None:
            row = ' '.join(self.item.split())
            m = re.fullmatch(r'(P\d+) (.*?Data Cent(?:re|er).*?) [–-] ([\d,]+) MW',row,re.I)
            if m:
                self.contracts[m[1]] = int(m[3].replace(',',''))
            self.item = None

def download(url):
    req = Request(url,headers={'User-Agent':'CoolCode.ca Megawatt Queue / public connection list review'})
    for attempt in range(3):
        try:
            with urlopen(req,timeout=50,context=ssl.create_default_context(cafile=os.getenv('CODEX_PROXY_CERT'))) as response:
                require(urlsplit(response.url).hostname in ('www.aeso.ca','aeso.ca'),'Unrecognized host')
                data = response.read(8_000_001)
                require(1_000<len(data)<=8_000_000,'Check file size')
                return data
        except OSError:
            if attempt==2:
                raise
            time.sleep(attempt*4+3)

def as_date(d):
    if isinstance(d,(dt.date,dt.datetime)):
        return d.isoformat()[:10]
    if d is None or d=='':
        return None
    require(isinstance(d,str) and d.strip() and len(d)<140, f'Unexpected date {d}')
    return d.strip()

def project(r,line):
    status,name,area,cluster,kind,mwtype,stage,modelled,included,applied,*parts = r
    require(re.fullmatch(r'(?:Active|Cluster \d+|ISD Under Review|On Hold|Recently Energized|Recently Cancelled)',status),str(status))
    pid,desc=name.strip().split(' ',1)
    require(re.fullmatch('P[0-9]+',pid) and desc and area, f'Unexpected name {name}')
    require(included in ['Yes','No'] and str(stage).isdigit(), f'Check inclusion or stage {name}')
    changes=[]
    for index in range(3):
        _,value,date=parts[index*3:index*3+3]
        if value is None and not date:
            continue
        require(value is None or (type(value) in [float,int] and math.isfinite(value) and abs(value)<100000),
                f'Bad MW {value} for {name}')
        changes.append([index+1,value,as_date(date)])
    require(changes, 'Missing all DTS entries '+name)
    require(sum(v or 0 for _,v,_ in changes)>=0, "Net load reduction needs review")
    return {'id':pid,'name':desc.strip(),'area':area.split('-',1)[-1],'type':mwtype,'process':kind,
            'status':status,'stage':int(stage),'included':included=='Yes','applied':as_date(applied),
            'changes':changes,'line':line}

def extract(rows):
    header = next(rows)
    require(list(header)==FIELDS,'Unrecognized AESO columns, review layout')
    entries = {}
    total=0
    for i,row in enumerate(rows,2):
        if not any(row):
            continue
        total+=1
        require(isinstance(row[5],str),'Missing MW Type')
        if 'data load' not in row[5].lower():
            continue
        record = project(row,i)
        require(record['id'] not in entries,'Duplicate ID '+record['id'])
        entries[record['id']]=record
    require(total >= CONFIG['minimum_list_rows'] and entries,'Empty or incomplete AESO selection')
    return list(entries.values())

def parse(data):
    from openpyxl import load_workbook
    book=load_workbook(io.BytesIO(data),read_only=True,data_only=True)
    try:
        sheet=book['Connection Project List']
        require(sheet.max_row<5000 and sheet.max_column==len(FIELDS),'Unexpected sheet size')
        return extract(iter(sheet.values))
    finally:
        book.close()

def digest(data):
    return hashlib.sha256(data).hexdigest()

def collect(old,fixture=None,full=False):
    def read(url,local):
        return (fixture/local).read_bytes() if fixture else download(url)
    cat=Catalog()
    cat.feed(read(CONFIG['list'],'reporting.html').decode('utf-8-sig'))
    cat.close()
    links={key:url for key,url in cat.books.items() if key>=CONFIG['first']}
    require(links and max(links)==cat.current and max(links)>=old.get('latest',''),'Stale or ambiguous AESO list')
    require(CONFIG['first'] in links or old.get('months'),'No baseline')
    allocated=Catalog()
    allocated.feed(read(CONFIG['large'],'loads.html').decode('utf-8-sig'))
    allocated.close()
    require(sum(allocated.contracts.values())==CONFIG['phase_one_reference_mw'],'Phase 1 terms changed, review')
    months=dict(old.get('months',{}))
    todo=[key for key in sorted(links) if full or key not in months or links[key]!=months[key]['url']
          or key in sorted(links)[-CONFIG['check_recent']:]]
    require(len(todo)<=CONFIG['backfill_limit'],'Unexpected volume')
    for key in todo:
        url=links[key]
        raw=read(url, url.rsplit('/',1)[1])
        prev=months.get(key,{})
        if prev.get('sha256')==digest(raw) and prev.get('url')==url:
            continue
        rows=parse(raw)
        if months:
            baseline=prev or months.get(max((k for k in months if k<key),default=''))
            if baseline:
                require(len(rows)>=len(baseline['projects'])*0.5, f'Check coverage drop for {key}')
        entry={'url':url,'sha256':digest(raw),'captured':DATE,'projects':rows}
        if prev:
            entry['earlier']=prev.get('earlier',[]) + [{k:v for k,v in prev.items() if k!='earlier'}]
        months[key]=entry
        print(key,len(rows),'projects')
    contracts=list(old.get('contracts',[]))
    if not contracts or contracts[-1]['mw']!=allocated.contracts:
        contracts.append({'observed':DATE,'mw':allocated.contracts})
    return {'checked':DATE,'latest':max(months),'source':CONFIG['list'],'phase1':CONFIG['large'],
            'contracts':contracts,'pairs':CONFIG['project_pairs'],'months':dict(sorted(months.items()))}

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--offline',type=Path,help='Folder with reporting.html, loads.html and linked workbooks')
    cli.add_argument('--all',action='store_true',help='Recheck every linked comparable edition')
    args=cli.parse_args()
    old=json.loads(DEST.read_text()) if DEST.exists() else {}
    merged=collect(old,args.offline,args.all)
    tmp=DEST.with_suffix('.tmp')
    tmp.write_text(json.dumps(merged,ensure_ascii=False,separators=(',',':'))+'\n')
    tmp.replace(DEST)
    print('Checked',DATE,'|',len(merged['months']),'editions through',merged['latest'])

if __name__=='__main__':
    main()
