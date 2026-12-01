import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const baseURL = process.env.AGENDA_URL || 'http://127.0.0.1:4310';
assert(['localhost','127.0.0.1'].includes(new URL(baseURL).hostname), 'Use um ambiente de demonstração local.');
const password = process.env.DEMO_PASSWORD;
assert(password, 'Informe DEMO_PASSWORD para as contas fictícias.');
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
const manager = await browser.newContext({baseURL});
const mobile = await browser.newContext({baseURL, viewport:{width:390,height:844}, isMobile:true, hasTouch:true, colorScheme:'dark'});
const updated = [];
const title = 'Conferência ' + randomUUID().slice(0,8);
async function signIn(context,email) {
  const page = await context.newPage();
  page.on('pageerror',error=>console.error('Erro na página:',error.message));
  await page.goto('/');
  const theme = await page.locator('html').evaluate(root=>{
    const style = getComputedStyle(root);
    return {scheme:style.colorScheme.split(' ').sort(),background:style.backgroundColor};
  });
  assert.deepEqual(theme,{scheme:['light','only'],background:'rgb(244, 245, 239)'});
  await page.getByLabel('E-mail').fill(email);
  await page.locator('input[name=password]').fill(password);
  await page.getByRole('button',{name:'Entrar'}).click();
  await page.getByLabel('Nova senha').waitFor();
  await page.getByLabel('Senha temporária').fill(password);
  await page.getByLabel('Nova senha').fill(randomUUID());
  await page.getByRole('button',{name:'Salvar senha'}).click();
  await page.getByRole('heading',{name:'Calendário mensal'}).waitFor();
  const user = await (await context.request.get('/api/auth/session')).json();
  updated.unshift(user.id);
  return page;
}
try {
  await mkdir('test-results',{recursive:true});
  const dashboard = await signIn(manager,'gestora@agenda.test');
  const phone = await signIn(mobile,'ana@agenda.test');
  const date = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+86400000));
  const day = new Date(date+'T12:00:00Z').getUTCDay();
  await dashboard.getByRole('link',{name:/Nova rotina/}).click();
  const form=dashboard.getByRole('dialog');
  await form.getByLabel('Título').fill(title);
  await form.getByLabel('Instrução').fill('Conferir balcão de atendimento');
  await form.getByLabel('Setor').selectOption({label:'Recepção'});
  await form.getByLabel('Repetição').selectOption({label:'Semanal'});
  const person = form.getByLabel('Responsável da escala');
  await person.selectOption({label:'Ana'});
  await form.getByLabel('Data inicial').fill(date);
  await form.getByLabel('Horário').fill('07:00');
  for(const index of [day,(day+2)%7]){
    const button=form.locator('fieldset .days button').nth(index);
    if(await button.getAttribute('aria-pressed')!=='true')await button.click();
  }
  await person.selectOption({label:'Bia'});
  assert.equal(await form.locator('fieldset .days [aria-pressed=true]').count(),0);
  await form.locator('fieldset .days button').nth(day).click();
  await person.selectOption({label:'Ana'});
  assert.equal(await form.locator('fieldset .days [aria-pressed=true]').count(),2);
  await form.getByRole('button',{name:'Salvar'}).click();
  const routine = dashboard.locator('article').filter({hasText:title});
  await routine.getByText(/Bia/).waitFor();
  await dashboard.getByRole('link',{name:'Calendário'}).click();
  await dashboard.goto('/#calendar/'+date);
  await dashboard.getByRole('heading',{name:'Calendário mensal'}).waitFor();
  await phone.goto('/#calendar/'+date);
  await phone.locator('a.day').first().waitFor();
  await phone.screenshot({path:'test-results/calendario-mobile.png',fullPage:true});
  await dashboard.screenshot({path:'test-results/calendario-desktop.png',fullPage:true});
  assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Calendário ultrapassa largura móvel');
  for(const page of [dashboard,phone]){
    await page.locator('a.day[href="#day/'+date+'"]').click();
    await page.getByRole('heading',{name:title}).waitFor();
  }
  assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Quadro ultrapassa largura móvel');
  const card = phone.locator('article').filter({hasText:title});
  await card.getByText('Registrar impedimento').click();
  assert(await phone.getByRole('button',{name:'Salvar',exact:true}).isDisabled());
  const reason='Aguardando chave do balcão';
  await phone.getByLabel('Motivo do impedimento').fill(reason);
  await phone.getByRole('button',{name:'Salvar',exact:true}).click();
  const start=Date.now();
  await dashboard.locator('article').filter({hasText:title}).getByText(reason).waitFor({timeout:60000});
  console.log('Atualização automática em '+((Date.now()-start)/1000).toFixed(1)+' s');
  await phone.screenshot({path:'test-results/quadro-mobile.png',fullPage:true});
  await card.getByRole('button',{name:'Concluir'}).click();
  await phone.locator('.lane').filter({has:phone.getByRole('heading',{name:/Concluída/})}).getByRole('heading',{name:title}).waitFor();
  await dashboard.locator('article').filter({hasText:title}).getByText('Histórico').click();
  const dialog=dashboard.getByRole('dialog');
  await dialog.getByText('Com impedimento → Concluída').waitFor();
  await dialog.getByText('Pendente → Com impedimento').waitFor();
  await dialog.getByText(reason).waitFor();
  assert.equal(await dialog.getByText(/Ana ·/).count(),2);
  await dialog.getByRole('button',{name:'Fechar'}).click();
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await dashboard.route('**/api/occurrences?*',async route=>{
    await gate;
    await route.continue();
  });
  try {
    await dashboard.getByRole('button',{name:'Próximo período'}).click();
    await dashboard.getByRole('heading',{name:title}).waitFor({state:'hidden'});
  } finally {release();}
  console.log('Calendário, Kanban móvel, impedimento, conclusão e histórico aprovados.');
} finally {
  try {
    for(const id of updated){
      const response=await manager.request.post('/api/users/'+id+'/reset',{data:{password}});
      assert(response.ok(),'Falha ao restaurar acesso temporário da conta fictícia');
    }
  } finally {await browser.close();}
}
