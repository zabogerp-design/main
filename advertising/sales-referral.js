const code=new URL(location.href).searchParams.get('ref');
if(code!==null){
 const form=document.getElementById('interest-form');
 const notice=document.createElement('p');notice.setAttribute('role','status');notice.textContent='You are enquiring through a sales representative referral. Your enquiry will be sent directly to the Townhouses advertising team.';
 form.before(notice);
 const note=form.querySelector('small');note.textContent='Your details will be stored for the advertising team and the referring representative to follow up on your enquiry.';
 const submit=form.querySelector('button[type="submit"]');let pending=false;
 form.addEventListener('submit',async e=>{
  e.preventDefault();e.stopImmediatePropagation();if(pending)return;
  if(!/^[a-f0-9]{32}$/.test(code)){notice.textContent='This referral link is invalid. Please ask the representative for the correct link or visit the advertising page without a referral.';return}
  pending=true;submit.disabled=true;notice.textContent='Sending your enquiry…';
  try{
   const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.117.3');
   const db=createClient('https://fudujpxplvlrcwtdcaas.supabase.co',"sb_publishable_cDLWnKhbvN-hPrwhbgBXcQ_dTgQApP0",{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const d=new FormData(form);
   const {error}=await db.from('advertising_sales_leads').insert({referral_code:code,business_name:String(d.get('business')).trim(),contact_name:String(d.get('name')).trim(),email:String(d.get('email')).trim(),phone:d.get('phone')||null,requested_format:d.get('format')||null,requested_duration:d.get('duration')||null,notes:d.get('message')||null});
   if(error)throw Error(error.message);
   form.reset();form.hidden=true;notice.textContent='Thank you! Your enquiry has been recorded. The advertising team will confirm availability, pricing and payment arrangements. No booking or payment has been made yet.';
  }catch(err){notice.textContent='Your enquiry could not be recorded: '+(err.message||'Please try again.');submit.disabled=false;pending=false}
 },true);
}
