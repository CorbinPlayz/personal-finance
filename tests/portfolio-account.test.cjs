const test=require('node:test'),assert=require('node:assert'),fs=require('fs');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
test('portfolio shows as its own account card',()=>{
 assert.match(html,/function portfolioAccountCard\(\)/);
 assert.match(html,/\$\{portfolioAccountCard\(\)\}<button class="add-account-card"/);
 assert.match(html,/case'open-stocks':navigate\('Stocks'\)/);
 assert.match(html,/Not counted in Total balance/);
});
test('portfolio card has no edit or delete',()=>{
 const m=html.match(/function portfolioAccountCard\(\)\{[\s\S]*?\n function|function portfolioAccountCard\(\)\{[\s\S]*?function renderAccounts/)[0];
 assert.doesNotMatch(m,/delete-account|edit-account/);
});
