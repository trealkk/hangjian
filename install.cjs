'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const crypto=require('node:crypto');
const base=path.join(os.homedir(),'Library/Application Support');
const target=path.join(base,'HangjianReader');
const hosts=path.join(base,'Google/Chrome/NativeMessagingHosts');
const manifest=require('./extension/manifest.json');
const id=crypto.createHash('sha256').update(Buffer.from(manifest.key,'base64')).digest('hex').slice(0,32).replace(/./g,c=>'abcdefghijklmnop'[parseInt(c,16)]);
const name='cn.hangjian.reader';
const config=path.join(hosts,name+'.json');
const native=path.join(target,'native/host.cjs');
const check=path.join(target,'.installed');
if(process.platform!=='darwin'||id!=='gaaobopmpomnhopgbklapmfoamfobjac')throw Error('Unsupported platform or ID');
if(fs.existsSync(target)&&(!fs.existsSync(check)||fs.readFileSync(check,'utf8')!==id||fs.lstatSync(target).isSymbolicLink()))throw Error('Unrelated directory present');
if(fs.existsSync(config)&&(fs.lstatSync(config).isSymbolicLink()||JSON.parse(fs.readFileSync(config)).path!==native))throw Error('Native host name already used');
if(process.argv.includes('--uninstall')){
  if(fs.existsSync(config))fs.unlinkSync(config);
  if(fs.existsSync(check))fs.rmSync(target,{recursive:true});
  console.log('已移除行间本机文件。请同时在 Chrome 中移除扩展。');
  process.exit();
}
fs.mkdirSync(target,{recursive:true,mode:0o700});
fs.writeFileSync(check,id,{mode:0o600});
fs.mkdirSync(hosts,{recursive:true,mode:0o700});
for(const dir of ['extension','native']){
  const dest=path.join(target,dir);
  fs.cpSync(path.join(__dirname,dir),dest,{recursive:true,force:true});
}
fs.chmodSync(native,0o700);
fs.writeFileSync(config,JSON.stringify({name,description:'行间 · Codex 翻译连接',path:native,type:'stdio',allowed_origins:['chrome-extension://'+id+'/']},null,2),{mode:0o600});
console.log('Chrome 扩展目录',path.join(target,'extension'));
console.log('本机连接程序',config);
