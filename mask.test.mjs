import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const html = readFileSync(new URL('index.html',import.meta.url),'utf8')
const mask = runInNewContext(html.split('<script id="engine">')[1].split('</script>')[0] + '\nmask')
for (const [name,input,expected,terms] of [
  ['preserves whitespace','\nplain  text\n','\nplain  text\n'],
  ['email aliases','a+b@example.org.','[EMAIL_1].'],
  ['accented email local part','müller@example.org','[EMAIL_1]'],
  ['internationalized email domain','δοκιμή@παράδειγμα.δοκιμή.','[EMAIL_1].'],
  ['Punycode TLD','demo@example.xn--jxalpdlp','[EMAIL_1]'],
  ['uppercase ASCII email','A@EXAMPLE.ORG','[EMAIL_1]'],
  ['email decomposed accent','jose\u0301@example.org','[EMAIL_1]'],
  ['internationalized email repeated','用户@example.org 用户@example.org','[EMAIL_1] [EMAIL_1]'],
  ['reuses labels','a@b.co z@b.co a@b.co','[EMAIL_1] [EMAIL_2] [EMAIL_1]'],
  ['avoids existing placeholders','[IP_1] 192.0.2.4:80','[IP_1] [IP_2]:80'],
  ['international phone','+91 99999 00000','[PHONE_1]'],
  ['bearer','Bearer example.token','Bearer [SECRET_1]'],
  ['basic authorization','Authorization: Basic ZGVtbzpkZW1v','Authorization: Basic [SECRET_1]'],
  ['proxy authorization','proxy-authorization: BASIC ZGVtbzpkZW1vIQ==','proxy-authorization: BASIC [SECRET_1]'],
  ['JSON basic authorization','{"Authorization": "Basic ZGVtbzpkZW1v"}','{"Authorization": "Basic [SECRET_1]"}'],
  ['basic ordinary prose','A basic example','A basic example'],
  ['quoted JSON','{"password":"two words"}','{"password":[SECRET_1]}'],
  ['configuration','APP_API_KEY=demo','APP_API_KEY=[SECRET_1]'],
  ['dotenv token punctuation','API_TOKEN=demo&TAIL;END','API_TOKEN=[SECRET_1]'],
  ['dotenv API key punctuation','  export APP_API_KEY=demo,TAIL;END','  export APP_API_KEY=[SECRET_1]'],
  ['dotenv multiline assignments','TOKEN=demo&TAIL\nAPP_SECRET=other;TAIL','TOKEN=[SECRET_1]\nAPP_SECRET=[SECRET_2]'],
  ['dotenv punctuation leaves comment','API_TOKEN=demo&TAIL # note','API_TOKEN=[SECRET_1] # note'],
  ['dotenv quotes preserve current behavior','APP_API_KEY="demo, two words"','APP_API_KEY=[SECRET_1]'],
  ['query string','?access_token=demo&x=1','?access_token=[SECRET_1]&x=1'],
  ['token prefix','ghp_abcdefghijkl','[SECRET_1]'],
  ['literal terms','C++ [A] foo','[TERM_1] [TERM_2] foo','c++, [a]'],
  ['overlapping matches','Mira@example.org','[EMAIL_1]','Mira'],
  ['merged terms','abcdef','[TERM_1]','abcd,cdef'],
  ['preserves markup as text','<b>hi</b>','<b>hi</b>'],
]) test(name,()=>assert.equal(mask(input,terms).parts.join(''),expected))
test('fails closed on oversized input',()=>assert.throws(()=>mask('a'.repeat(100001))))
test('counts repeated values',()=>{
  const {count,unique} = mask('a@b.co a@b.co')
  assert.equal(count,2)
  assert.equal(unique,1)
})
test('overlapping copies of one term',()=>assert.equal(mask('ababa','aba').parts.join(''),'[TERM_1]'))
test('password punctuation',()=>assert.equal(mask('password=a&b;c').parts.join(''),'password=[SECRET_1]'))

for (const [name,input,expected] of [
  ['request cookie header','Cookie: session=demo-session; profile=fictional','Cookie: [SECRET_1]'],
  ['response cookies','Set-Cookie: sid=demo-value; HttpOnly; Secure\r\nX-Demo: ok','Set-Cookie: [SECRET_1]\r\nX-Demo: ok'],
  ['case and indent','  cOoKiE:\tflag=fictional; value=two\nnext line','  cOoKiE:\t[SECRET_1]\nnext line'],
  ['repeated cookie value','Cookie: sid=demo\nCookie: sid=demo','Cookie: [SECRET_1]\nCookie: [SECRET_1]'],
  ['empty cookie header','Cookie: \nX-Demo: fictional','Cookie: \nX-Demo: fictional'],
  ['prose mentioning cookies','An example Cookie: fictional prose','An example Cookie: fictional prose'],
]) test(name,()=>assert.equal(mask(input).parts.join(''),expected))
test('cookie value unions overlapping email and credential matches',()=>assert.equal(
  mask('Cookie: user=test@example.org; password=demo; session=fictional').parts.join(''),
  'Cookie: [SECRET_1]'
))
test('whitespace-only header is preserved',()=>assert.equal(
  mask('Set-Cookie:\t \r\nX-Demo: fictional').parts.join(''),
  'Set-Cookie:\t \r\nX-Demo: fictional'
))

for (const [name,input,expected] of [
  ['JSON request cookie', '{"Cookie":"session=fictional; theme=demo"}', '{"Cookie":"[SECRET_1]"}'],
  ['JSON response cookie', '{"set-cookie": "sid=example; HttpOnly; Secure"}', '{"set-cookie": "[SECRET_1]"}'],
  ['escaped quote in cookie', String.raw`{"COOKIE":"session=example\"tail; flag=demo"}`, '{"COOKIE":"[SECRET_1]"}'],
  ['JSON repeated cookie', '{"Cookie":"sid=fictional","Set-Cookie":"sid=fictional"}', '{"Cookie":"[SECRET_1]","Set-Cookie":"[SECRET_1]"}'],
  ['JSON empty cookie', '{"Cookie":""}', '{"Cookie":""}'],
  ['JSON whitespace between fields', '{"Cookie"\n :\n "sid=fictional"}', '{"Cookie"\n :\n "[SECRET_1]"}'],
]) test(name,()=>assert.equal(mask(input).parts.join(''),expected))

for (const [name,input,expected] of [
  ['JSON Set-Cookie array', '{"headers":{"set-cookie":["sid=fictional; HttpOnly","refresh=demo; Secure"],"content-type":"text/plain"}}', '{"headers":{"set-cookie":[SECRET_1],"content-type":"text/plain"}}'],
  ['JSON Cookie array across lines', '{"COOKIE"\n:\n["sid=fictional","theme=example"],"note":"keep"}', '{"COOKIE"\n:\n[SECRET_1],"note":"keep"}'],
  ['JSON cookie array containing escaped quote and bracket', String.raw`{"set-cookie":["sid=demo\"tail]","profile=fictional"],"note":"keep"}`, '{"set-cookie":[SECRET_1],"note":"keep"}'],
  ['JSON cookie nested array', '{"set-cookie":[["sid=fictional"],"other=example"],"note":"keep"}', '{"set-cookie":[SECRET_1],"note":"keep"}'],
  ['repeated JSON cookie array', '{"Cookie":["sid=fictional"],"Set-Cookie":["sid=fictional"]}', '{"Cookie":[SECRET_1],"Set-Cookie":[SECRET_1]}'],
  ['JSON cookie empty array', '{"Cookie":[ \n ],"note":"keep"}', '{"Cookie":[ \n ],"note":"keep"}'],
  ['unrelated JSON array preserved', '{"notes":["sid=fictional","other=example"]}', '{"notes":["sid=fictional","other=example"]}'],
  ['JSON cookie array overlaps email and credential rules', '{"Cookie":["user=demo@example.org","password=fictional;flag=demo"]}', '{"Cookie":[SECRET_1]}'],
  ['truncated JSON cookie array', '{"Cookie":["sid=fictional","tail=example"', '{"Cookie":[SECRET_1]'],
  ['truncated JSON cookie element containing bracket', '{"set-cookie":["sid=fictional] and remaining text', '{"set-cookie":[SECRET_1]'],
  ['truncated JSON cookie array dangling escape', '{"Cookie":["sid=fictional' + '\\', '{"Cookie":[SECRET_1]'],
]) test(name,()=>assert.equal(mask(input).parts.join(''),expected))

for (const [name,input,expected] of [
  ['PKCS8 private key', 'before\n-----BEGIN PRIVATE KEY-----\nfictional-data\n-----END PRIVATE KEY-----\nafter', 'before\n[SECRET_1]\nafter'],
  ['RSA private key with CRLF', '-----BEGIN RSA PRIVATE KEY-----\r\nfictional-data\r\n-----END RSA PRIVATE KEY-----\r\nnext', '[SECRET_1]\r\nnext'],
  ['encrypted private key', '-----BEGIN ENCRYPTED PRIVATE KEY-----\nfictional-data\n-----END ENCRYPTED PRIVATE KEY-----', '[SECRET_1]'],
  ['OpenSSH private key', '-----BEGIN OPENSSH PRIVATE KEY-----\nfictional-data\n-----END OPENSSH PRIVATE KEY-----', '[SECRET_1]'],
  ['two separate private key blocks', '-----BEGIN EC PRIVATE KEY-----\nfirst\n-----END EC PRIVATE KEY-----\nkeep me\n-----BEGIN PRIVATE KEY-----\nsecond\n-----END PRIVATE KEY-----', '[SECRET_1]\nkeep me\n[SECRET_2]'],
  ['truncated key fails closed', 'before\n-----BEGIN PRIVATE KEY-----\nfictional-data\nremaining text', 'before\n[SECRET_1]'],
  ['mismatched footer is not a valid end marker', '-----BEGIN RSA PRIVATE KEY-----\nfictional-data\n-----END EC PRIVATE KEY-----\nmore secret material\n-----END RSA PRIVATE KEY-----\nkeep me', '[SECRET_1]\nkeep me'],
  ['certificate is not a private key', '-----BEGIN CERTIFICATE-----\ncertificate-fixture\n-----END CERTIFICATE-----', '-----BEGIN CERTIFICATE-----\ncertificate-fixture\n-----END CERTIFICATE-----'],
]) test(name,()=>assert.equal(mask(input).parts.join(''),expected))

for (const [name,input,expected] of [
  ['truncated JSON password', '{"password":"two words', '{"password":[SECRET_1]'],
  ['truncated quoted dotenv token', 'API_TOKEN="fictional, token tail\nNEXT=demo', 'API_TOKEN=[SECRET_1]'],
  ['truncated single quoted secret', "APP_SECRET='fictional tail", 'APP_SECRET=[SECRET_1]'],
  ['truncated password with dangling escape', 'password="fictional tail' + '\\', 'password=[SECRET_1]'],
  ['closed quote leaves following text', 'token="two words" ordinary text', 'token=[SECRET_1] ordinary text'],
  ['escaped quotes in complete secret', String.raw`{"password":"demo\"tail"}`, '{"password":[SECRET_1]}'],
  ['truncated cookie JSON value', '{"Cookie":"sid=fictional; theme=demo', '{"Cookie":"[SECRET_1]'],
  ['truncated cookie with dangling escape', '{"Cookie":"sid=fictional' + '\\', '{"Cookie":"[SECRET_1]'],
]) test(name,()=>assert.equal(mask(input).parts.join(''),expected))
test('multiline complete quoted token preserves following text',()=>assert.equal(
  mask('TOKEN="first\nsecond"\nNEXT=example').parts.join(''),
  'TOKEN=[SECRET_1]\nNEXT=example'
))
test('truncated cookie across lines masks the full tail',()=>assert.equal(
  mask('{"Cookie":"demo\nsecond line').parts.join(''),
  '{"Cookie":"[SECRET_1]'
))
test('near limit truncated quoted token masks bounded input',()=>assert.equal(
  mask('token="'+'x'.repeat(99990)).parts.join(''),
  'token=[SECRET_1]'
))
test('empty truncated cookie remains unchanged',()=>assert.equal(
  mask('{"Cookie":"').parts.join(''),
  '{"Cookie":"'
))
test('closed multiline JSON cookie preserves following fields',()=>assert.equal(
  mask('{"Cookie":"first\r\nsecond","note":"keep"}').parts.join(''),
  '{"Cookie":"[SECRET_1]","note":"keep"}'
))
test('escaped final quote cannot terminate truncated token',()=>assert.equal(
  mask(String.raw`token="fictional tail\"`).parts.join(''),
  'token=[SECRET_1]'
))
