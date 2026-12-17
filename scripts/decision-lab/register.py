"""macOS only. CLI registration is interactive and never prints a password or key."""
from pathlib import Path
import ctypes as ct, os, re, json, secrets, sys, subprocess
os.umask(0o077)
root=Path(sys.argv[1]).resolve()
profile='decision-lab-'+root.name.lower()
url='https://api.knowz.io'
if not re.fullmatch(r'trial-[a-zA-Z0-9]{6,16}',root.name): raise SystemExit('Choose a new private trial-XXXXXX directory')
root.mkdir(mode=0o700,parents=True,exist_ok=True)
if root.stat().st_mode&0o077: raise SystemExit('Expected private lab directory')
home=root/'hosted'
if home.exists():raise SystemExit('Registration already attempted. Inspect the CLI profile before retrying.')
email=input('New hosted email: ').strip()
if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email):raise SystemExit('Expected a new email')
if input('Confirm age 13+ and authorize a new Knowz Decision Lab tenant (yes): ').strip()!='yes':raise SystemExit('No registration')
home.mkdir(mode=0o700)
env={'HOME':str(home),'KNOWZ_CONFIG_DIR':str(home/'.knowz'),'PATH':os.environ['PATH'],'USER':os.environ['USER']}
args=['--api-url',url,'--profile',profile,'--json']
def call(cmd,stdin=None):
 res=subprocess.run(['knowz',*cmd,*args],env=env,cwd=home,capture_output=True,input=stdin,timeout=80)
 if res.returncode:
  safe=res.stderr.decode()[:280].replace(email,'[email]').replace(password.decode(),'[password]')
  raise SystemExit('CLI failed: '+re.sub(r'[a-zA-Z0-9_./+=-]{22,}','[redacted]',safe))
 return json.loads(res.stdout)
password=(secrets.token_urlsafe(36)+'!yT7').encode()
if call(['status']).get('authenticated'):raise SystemExit('Profile is not empty')
# Put the new password in the login keychain without command-line arguments or a plaintext file.
service=('Knowz Decision Lab '+root.name).encode()
keychain=ct.CDLL('/System/Library/Frameworks/Security.framework/Security')
result=keychain.SecKeychainAddGenericPassword(None,len(service),service,len(email.encode()),email.encode(),len(password),password,None)
if result!=0:raise SystemExit('Could not add new Keychain entry: '+str(result))
reg=call(['login','--register','--name','Knowz Decision Lab','--email',email,'--password-stdin','--age-13-plus'],password+b'\n')
who=call(['whoami'])
tenant=who.get('tenant',{}).get('id')
if not tenant or tenant!=reg.get('tenantId') or who.get('user',{}).get('email','').lower()!=email.lower():raise SystemExit('Identity mismatch. No seeding.')
(root/'tenant.json').write_text(json.dumps(dict(profile=profile,tenant=tenant,items={})))
print('New hosted identity confirmed. Profile',profile)
