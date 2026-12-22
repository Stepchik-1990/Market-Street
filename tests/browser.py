from pathlib import Path
from playwright.sync_api import sync_playwright
import os
os.chdir(Path(__file__).resolve().parents[1])
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
    print('Chromium', b.version)
    p=b.new_page(viewport=dict(width=1440,height=1000))
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.set_default_timeout(3000)
    p.goto(Path('index.html').resolve().as_uri())
    click=p.click
    def state():
        return p.evaluate("JSON.parse(localStorage['market-street-v1'])")
    def shot(name,sel=None):
        p.evaluate("document.getElementById('toast').textContent=''")
        target=p.locator(sel) if sel else p
        target.screenshot(path='screenshots/'+name+'.png',animations='disabled')
    def trade(op,n):
        p.fill('#qty-bread',str(n))
        click('[data-op='+op+'][data-id=bread]')
    shot('01-start')
    trade('buy',10)
    trade('sale',3)
    old=state()
    assert old['cash']==2075 and old['stores'][0]['inventory']['bread']==7
    trade('sale',8)
    assert state()==old and 'только' in p.inner_text('#toast')
    click('#withdraw')
    assert state()['owner']==100 and state()['cash']==1975
    p.check('#rule-enabled')
    click('#save-rule')
    click('#next-day')
    assert any(r.get('auto') and r['type']=='buy' for r in state()['ledger'])
    click('#bulk')
    click('#expand')
    trade('buy',30)
    trade('sale',30)
    click('#expand')
    assert len(state()['stores'])==3
    p.check('#rule-enabled')
    click('#save-rule')
    click('#run-rule')
    click('#bulk')
    old=state()
    assert p.evaluate('Market.reconcile(s).ok')
    print('day',old['day'],'rows',len(old['ledger']),'cash',old['cash'],'owner',old['owner'])
    p.evaluate('window.scrollTo(0,0)')
    shot('02-network')
    shot('03-demand','.learning')
    shot('07-orders','.automation')
    click('#more')
    assert p.inner_text('#page').startswith('2 /')
    p.select_option('#ledger-store','shop2')
    p.select_option('#type-filter','sale')
    p.fill('#ledger-search','хлеб')
    p.fill('#from','32')
    p.fill('#to','38')
    rows=[r for r in old['ledger'] if r['type']=='sale' and r['store']=='shop2' and 32<=r['day']<=38 and r['product']=='bread']
    total=sum(r['amount'] for r in rows)
    assert rows and int(p.inner_text('#filtered-count'))==len(rows)
    assert int(''.join(filter(str.isdigit,p.inner_text('#net'))))==total
    print('selected',len(rows),'revenue',total)
    shot('04-ledger','.ledger')
    p.reload()
    assert state()==old
    p.select_option('#store','shop2')
    click('#reset-weights')
    assert state()['ledger']==old['ledger'] and state()['stores'][2]['forecast']['bread']==4
    p.fill('#inventory-search','хле')
    p.select_option('#stock-filter','in')
    assert p.locator('#inventory [data-op=buy]').count()==1
    p.fill('#inventory-search','')
    p.select_option('#stock-filter','all')
    for w in (320,390,540,768,900,1280):
        p.set_viewport_size(dict(width=w,height=880))
        assert p.evaluate('document.documentElement.scrollWidth')==w,w
        if w==390:
            shot('05-mobile','.inventory')
            shot('06-mobile-ledger','.ledger')
            trade('buy',2)
            assert state()['cash']==old['cash']-52
    p.select_option("#rule-product","coffee")
    p.fill("#rule-quantity","1000")
    click("#save-rule")
    before=state()
    click("#run-rule")
    assert state()["ledger"]==before["ledger"] and "Недостаточно" in p.inner_text("#last-event")
    p.evaluate("localStorage.setItem('market-street-v1','broken')")
    p.reload()
    trade("buy",2)
    assert p.evaluate("localStorage.getItem('market-street-v1')")== "broken"
    p.once("dialog",lambda dialog:dialog.accept())
    click("#reset-game")
    assert state()["cash"]==2200 and not state()["ledger"]
    assert not errors,errors
    print('PASS')
    b.close()
