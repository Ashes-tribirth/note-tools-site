const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/analytics/data.json',r=>r.fulfill({status:404,body:''}));
 await page.route('**/analytics/status.json',r=>r.fulfill({json:{state:'setup_required'}}));
 await page.goto('http://127.0.0.1:8765/analytics/');await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('設定待ち'));
 assert(await page.locator('#report').isHidden());
 const rows=[{name:'分析',count:14,previous:9,scope:'all'}];
 const period={start:'2026-09-17',end:'2026-09-23',previousStart:'2026-09-10',previousEnd:'2026-09-16',current:{users:42,sessions:63,views:136,searches:31,clicks:57},previous:{users:35,sessions:51,views:122,searches:32,clicks:46},daily:Array.from({length:7},(_,i)=>({date:`2026-09-${17+i}`,users:i+2,views:i*3,searches:i,clicks:i+1})),tools:{status:'ok',rows:[{name:'これは検証用のとても長いツール名です・公開データではありません',author:'テスト作者',count:26,previous:0}]},keywords:{status:'ok',rows,withheld:3},zeroSearches:{status:'ok',rows},filters:{status:'ok',rows:[{name:'活動を分析・記録する',kind:'カテゴリ',count:7,previous:2}]},sources:[{name:'note',count:30},{name:'検索エンジン',count:14},{name:'直接アクセス',count:18},{name:'その他',count:1}],audience:{new:24,returning:22}};
 let fixture={schemaVersion:1,generatedAt:new Date().toISOString(),timezone:'Asia/Tokyo',periods:{'7':period,'30':{...period,current:{...period.current,users:120}},today:{...period,throughHour:8}},warnings:[]};
 await page.route('**/analytics/data.json',r=>r.fulfill({json:fixture}));
 await page.route('**/analytics/status.json',r=>r.fulfill({json:{state:'ok'}}));
 await page.reload();await page.waitForSelector('#report:not([hidden])');
 assert((await page.locator('#metrics').innerText()).includes('42'));
 await page.screenshot({path:'mobile-check.png',fullPage:true});
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);}
 await page.locator('[data-period="30"]').click();assert((await page.locator('#metrics').innerText()).includes('120'));
 await page.locator('[data-period="today"]').click();assert((await page.locator('#notice').innerText()).includes('0時〜8時'));
 fixture.generatedAt='2020-01-01T00:00:00Z';await page.route('**/analytics/status.json',r=>r.fulfill({json:{state:'error'}}));await page.reload();await page.waitForSelector('#report:not([hidden])');assert((await page.locator('#notice').innerText()).includes('前回成功'));
 fixture.periods['7'].tools={status:'unavailable',reason:'GA4のカスタム定義が未登録です',rows:[]};fixture.periods['7'].keywords={status:'ok',rows:[]};await page.reload();await page.waitForSelector('#report:not([hidden])');assert((await page.locator('#tools').innerText()).includes('未登録'));assert((await page.locator('#keywords').innerText()).includes('記録はありません'));
 // Existing app, captured analytics with all external requests blocked.
 await page.route('https://**/*',r=>r.abort());
 await page.goto('http://127.0.0.1:8765/');await page.waitForSelector('.card');
 const count=await page.locator('.card').count();assert(count>0);
 for(const width of [320,390,768,1440]) {
  await page.setViewportSize({width,height:900});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Compass horizontal overflow '+width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>{window.captured=[];window.compassAnalytics={event:(name,params)=>captured.push({name,params})};});
 assert(await page.locator('#filterPanel').evaluate(el=>!el.open));
 assert(await page.locator('#recentUpdates').evaluate(el=>!el.open));
 const cardTop=await page.locator('.card').first().evaluate(el=>el.getBoundingClientRect().top);
 assert(cardTop<844,'First tool card should be visible on initial mobile screen: '+cardTop);
 await page.locator('#searchInput').fill('zzzzzz-no-match');await page.waitForTimeout(850);
 let tracked=await page.evaluate(()=>captured);assert(tracked.some(e=>e.name==='compass_search_zero'&&e.params.result_count===0&&e.params.search_scope==='all'));
 await page.locator('#searchInput').fill('private@example.com');await page.waitForTimeout(850);tracked=await page.evaluate(()=>captured);assert(tracked.some(e=>e.params.search_term==='[非収集]'));
 const showAll=page.locator('#toolsGrid [data-filter="all"]');
 const purpose='画像・デザインを作る';
 await showAll.click();assert.equal(await page.locator('.card').count(),count);
 // Filter panel: choose conditions, then a search with no match is tracked as filtered.
 await page.locator('#openPanel').click();assert(await page.locator('#panelPurpose').isVisible());
 await page.locator(`#panelPurpose [data-value="${purpose}"]`).click();await page.locator('#panelApply').click();
 await page.locator('#searchInput').fill('zzzz-no-match');await page.waitForTimeout(850);tracked=await page.evaluate(()=>captured);assert(tracked.some(e=>e.name==='compass_search_zero'&&e.params.search_scope==='filtered'));
 await showAll.click();await page.locator('.favorite-btn').first().click();await page.locator('#favoriteView').click();assert.equal(await page.locator('.card').count(),1);
 await page.locator('#favoriteView').click();assert.equal(await page.locator('.card').count(),count);
 // UX: purpose shortcut keeps the other conditions, reveals results, and allows individual reset.
 await page.setViewportSize({width:390,height:844});
 await page.locator('#openPanel').click();
 await page.locator('#panelPrice [data-value="無料"]').click();
 await page.locator('#panelPrice [data-value="条件付き無料"]').click();
 const priceCount=async value=>Number(await page.locator(`#panelPrice [data-value="${value}"] .option-count`).innerText());
 const both=await priceCount('無料')+await priceCount('条件付き無料');
 assert.equal(parseInt(await page.locator('#panelApply').innerText(),10),both);
 await page.locator('#panelApply').click();
 assert.equal(await page.locator('.card').count(),both,'Two prices can be chosen together');
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
 await page.locator(`#purposeButtons [data-value="${purpose}"]`).click();
 assert(await page.locator(`#filterChips [data-filter="category:${purpose}"]`).isVisible());
 assert(await page.locator('#filterChips [data-filter="price:無料"]').count()===1,'Purpose shortcut keeps the price');
 const narrowed=await page.locator('.card').count();assert(narrowed>0&&narrowed<both);
 await page.waitForTimeout(750); // Allow smooth scrolling to finish without CSP-unsafe waitForFunction.
 assert(await page.evaluate(() => window.scrollY > 0),'Purpose shortcut should scroll toward results');
 // UX: conditions stay within reach in the middle of the list, and closing changes nothing.
 await page.evaluate(()=>window.scrollTo({top:2000,behavior:'instant'}));await page.waitForTimeout(200);
 assert(await page.locator('#openPanel').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),'Conditions should stay on screen');
 await page.locator('#openPanel').click();await page.locator('#panelPrice [data-value="無料"]').click();await page.locator('#closePanel').click();
 assert.equal(await page.locator('.card').count(),narrowed);
 await page.locator(`#filterChips [data-filter="category:${purpose}"]`).click();
 assert.equal(await page.locator('.card').count(),both);
 await page.goBack();await page.waitForTimeout(200);assert.equal(await page.locator('.card').count(),narrowed,'Back returns to the previous conditions');
 await page.locator('#clearChips').click();
 assert.equal(await page.locator('.card').count(),count);
 // UX: no matches offers direct recovery.
 await page.locator('#searchInput').fill('definitely-absent-test-phrase');
 assert.equal(await page.locator('.card').count(),0);
 assert(await showAll.isVisible());
 await showAll.click();
 assert.equal(await page.locator('.card').count(),count);
 // UX: explicit name sorting works even while the update-log filter is active.
 await page.locator('#recentUpdates summary').click();
 await page.locator('.update-log-filter').first().click();
 assert((await page.locator('.card').count())>1);
 await page.locator('#openPanel').click();await page.locator('#panelSort [data-value="name"]').click();await page.locator('#panelApply').click();
 const names=await page.locator('.card-title').allTextContents();
 assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'ja')));
 await page.locator('#clearChips').click();
 assert.equal(await page.locator('.card').count(),count);
 // Security and analytics contract: use synthetic content, never publish it.
 const audit=await browser.newPage({viewport:{width:390,height:844}});
 audit.on('pageerror',e=>errors.push(e.message));
 await audit.route('https://**/*',r=>r.abort());
 const hostile='安全 " data-audit-injected="yes <b>引用</b> & \'';
 const badDate='2026-12-20" data-audit-injected="yes';
 const rowsCSV=[
   ['ツール名','作者','カテゴリ','説明','公開状況','note記事リンク','最終更新日','サムネURL'],
   [hostile,'作者','画像・デザインを作る','<img src=x data-audit-injected=yes> & "引用"','無料','https://note.com/test/n/safe','2026-12-20','https://evil.invalid/image.png'],
   ['別の安全ツール','作者','記事を書く・編集する','テスト','有料（100円）','javascript:alert(1)','2026-12-20','javascript:alert(1)']
 ].map(row=>row.map(value=>'"'+value.replaceAll('"','""')+'"').join(',')).join('\n');
 await audit.route(/\/note(?:%20| )tools\.csv(?:\?|$)/,r=>r.fulfill({contentType:'text/csv; charset=utf-8',body:rowsCSV}));
 await audit.route('**/updates.json*',r=>r.fulfill({json:[{date:badDate,summary:'追加1件',changes:{added:[hostile]}}]}));
 await audit.goto('http://127.0.0.1:8765/');
 await audit.waitForSelector('.card');
 await audit.waitForSelector('.update-log-filter',{state:'attached'});
 assert.equal(await audit.locator('.card').count(),2);
 assert.equal(await audit.locator('.card-title').first().innerText(),hostile);
 assert.equal(await audit.locator('.favorite-btn').first().getAttribute('aria-label'),hostile+'をお気に入りに入れる');
 assert.equal(await audit.locator('.card-desc').first().innerText(),'<img src=x data-audit-injected=yes> & "引用"');
 assert.equal(await audit.locator('.update-log-filter').getAttribute('data-update-date'),badDate);
 assert.equal(await audit.locator('[data-audit-injected]').count(),0);
 assert.equal(await audit.locator('.card a').count(),1);
 assert.equal(await audit.locator('.card a').getAttribute('href'),'https://note.com/test/n/safe');
 assert.equal(await audit.locator('.card img').count(),0);
 assert.equal(await audit.locator('.design-credit').innerText(),'UI/UX Design by はしゃも');
 // The actual GA adapter queues events through gtag/dataLayer, not only through a stub.
 const gaEvents=async()=>audit.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>({name:x[1],params:x[2]})));
 const match=(events,name,params={})=>events.filter(e=>e.name===name&&Object.entries(params).every(([k,v])=>e.params[k]===v));
 await audit.locator('#searchInput').fill('安全');
 await audit.locator('#purposeButtons [data-value="画像・デザインを作る"]').click();
 await audit.waitForTimeout(850);
 let events=await gaEvents();
 assert.equal(match(events,'compass_search',{search_term:'安全',result_count:2,search_scope:'all'}).length,1);
 assert.equal(match(events,'compass_search',{search_term:'安全',search_scope:'filtered'}).length,0);
 assert.equal(match(events,'compass_purpose',{purpose:'画像・デザインを作る',selected:true}).length,1);
 assert.equal(match(events,'compass_filter',{filter_type:'category',filter_value:'画像・デザインを作る'}).length,1);
 await audit.locator('#openPanel').click();
 await audit.locator('#panelSearch').fill('引用');
 await audit.locator('#panelApply').click();
 await audit.waitForTimeout(850);
 events=await gaEvents();
 assert.equal(match(events,'compass_search',{search_term:'引用',result_count:1,search_scope:'filtered'}).length,1);
 await audit.locator('#openPanel').click();
 await audit.locator('#panelReset').click();
 await audit.locator('#closePanel').click();
 assert.equal(match(await gaEvents(),'compass_filter_reset').length,0);
 await audit.locator('#openPanel').click();
 await audit.locator('#panelReset').click();
 await audit.locator('#panelApply').click();
 assert.equal(match(await gaEvents(),'compass_filter_reset').length,1);
 await audit.locator('.favorite-btn').first().click();
 await audit.locator('#favoriteView').click();
 await audit.locator('#favoriteView').click();
 events=await gaEvents();
 assert.equal(match(events,'compass_favorite').length,1);
 assert.equal(match(events,'compass_filter',{filter_type:'favorites',filter_value:'on'}).length,1);
 assert.equal(match(events,'compass_filter',{filter_type:'favorites',filter_value:'off'}).length,1);
 await audit.evaluate(()=>document.addEventListener('click',e=>{if(e.target.closest('.card-link'))e.preventDefault();}));
 await audit.locator('.card-link').first().click();
 assert.equal(match(await gaEvents(),'tool_article_click',{tool_name:hostile,author:'作者',link_url:'https://note.com/test/n/safe'}).length,1);
 // Query is displayed literally; no injected nodes or attributes.
 await audit.locator('#searchInput').fill('" data-audit-injected="yes <b>注</b>');
 assert.equal(await audit.locator('[data-audit-injected]').count(),0);
 assert.equal(await audit.locator('#filterChips [data-filter="search"]').count(),1);
 await audit.locator('#toolsGrid [data-filter="all"]').click();
 await audit.locator('#searchInput').fill('zz-no-result');
 await audit.locator('#searchInput').press('Enter');
 await audit.waitForTimeout(850);
 events=await gaEvents();
 assert.equal(match(events,'compass_search',{search_term:'zz-no-result',result_count:0}).length,1);
 assert.equal(match(events,'compass_search_zero',{search_term:'zz-no-result',result_count:0}).length,1);
 await audit.close();
 assert.deepEqual(errors,[]);console.log(JSON.stringify({result:'passed',existingCards:count,widths:[320,390,768,1440],checks:['periods','charts','rankings','missing','stale','zero results','masked search','filters','favorites','no JS errors']}));
 await browser.close();
})();
