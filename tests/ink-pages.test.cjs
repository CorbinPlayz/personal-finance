const test=require('node:test'),assert=require('node:assert'),fs=require('fs');
const css=fs.readFileSync(__dirname+'/../theme-1.css','utf8');
test('ink uses thin veins and drifts without a full spin',()=>{
 assert.match(css,/ink-a\.webp/);assert.doesNotMatch(css,/@keyframes ns1Flow\{[^}]*rotate/);
 assert.doesNotMatch(css,/mix-blend-mode/);
});
test('pages animate in when switched',()=>{
 assert.match(css,/@keyframes nsPageIn/);assert.match(css,/#content\.nsx-page-enter>\*/);
});
test('page switch uses view transitions, but not for the home shortcut or reduced motion',()=>{
 const html=fs.readFileSync(__dirname+'/../index.html','utf8');
 assert.match(html,/function swapPage\(change,instant\)/);assert.match(html,/startViewTransition/);
 assert.match(html,/navigate\('Overview',true\)/);assert.match(css,/view-transition-name:nspage/);
});
test('slow computers fall back to a light mode and caches are busted',()=>{
 const html=fs.readFileSync(__dirname+'/../index.html','utf8');
 assert.match(html,/function autoLite\(\)/);assert.match(html,/theme-1\.css\?v=/);
 assert.match(css,/html\.ns-lite \*/);assert.match(css,/ink-a\.webp\?v=/);
});
