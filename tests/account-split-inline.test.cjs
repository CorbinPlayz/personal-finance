const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
test('Add transaction form offers an inline split choice for new income',()=>{
  assert.match(html,/id="splitInline"/);
  assert.match(html,/name="splitNow" checked/);
  assert.match(html,/\$\('splitInline'\)\?\.classList\.toggle\('hidden',type!=='Income'\)/);
  assert.match(html,/form\.querySelector\('\[name="splitNow"\]'\)/);
});
test('Delete account asks twice, re-confirms with Google, then erases data and the user',()=>{
  assert.match(html,/data-action="delete-account"/);
  assert.match(html,/case'delete-account':deleteMyAccount\(\)/);
  const fn=html.slice(html.indexOf('async function deleteMyAccount'),html.indexOf('async function handleGoogleSignOut'));
  assert.match(fn,/NORTHSTAR_PREVIEW/);
  assert.ok(fn.indexOf('reauthenticateWithPopup')<fn.indexOf('deleteDoc'));
  assert.ok(fn.indexOf('deleteDoc')<fn.indexOf('deleteUser'));
  assert.equal((fn.match(/showNorthstarDialog/g)||[]).length,2);
});
test('Version history is wired, daily, capped at 10 and hides itself without the rule',()=>{
  assert.match(html,/data-action="version-history"/);
  assert.match(html,/'users',uid,'versions',day/);
  assert.match(html,/ids\.slice\(0,Math\.max\(0,ids\.length-10\)\)/);
  assert.match(html,/permission-denied'\)versionsBlocked=true/);
  assert.match(fs.readFileSync(__dirname+'/../firestore.rules','utf8'),/users\/\{userId\}\/versions\/\{day\}/);
});
