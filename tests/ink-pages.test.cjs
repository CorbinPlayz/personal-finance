const test=require('node:test'),assert=require('node:assert'),fs=require('fs');
const css=fs.readFileSync(__dirname+'/../theme-1.css','utf8');
test('ink uses thin veins and drifts without a full spin',()=>{
 assert.match(css,/feFuncA type='table'/);assert.doesNotMatch(css,/@keyframes ns1Flow\{[^}]*rotate\(360deg\)/);
 assert.doesNotMatch(css,/mix-blend-mode/);
});
test('pages animate in when switched',()=>{
 assert.match(css,/@keyframes nsPageIn/);assert.match(css,/#content\.nsx-page-enter>\*/);
});
