"""Run only in a disposable archive of the managed service's 88fadfebb9 fixture."""
from pathlib import Path
import sys
here=Path(__file__).resolve().parent
file=Path('tests/Knowz.API.Tests/Authorization/AgentDecisionFeedTests.cs')
code=file.read_text()
if 'Probe(left,' in code or not Path('../restore.log').exists():
    sys.exit('Expected a fresh disposable .scratch/producer archive')
def append_after(marker,extra):
    global code
    assert code.count(marker)==1
    code=code.replace(marker,marker+'\n'+extra)
append_after('var recovered=await Pull(left,Cursor(saved));',(here/'bridge.cs.txt').read_text())
append_after('await Write(manager,new("withdraw",sequence,Reason:"Withdraw during disconnection"));','''
                await Probe(left,"interrupt","interrupted");
                await Probe(right,"pull","delete",i+1);
                await Probe(left,"read","denied");''')
append_after('await Write(manager,new("approve",sequence+3));','''
                await Probe(left,"pull","upsert",i+2);
                await Probe(right,"read","ok",i+2);''')
marker='await services.GetRequiredService<IRefreshTokenService>().RevokeAllForUserAsync(a.Member);'
index=code.index(marker,code.index('B-PROPAGATION-MS'))+len(marker)
file.write_text(code[:index]+'\n            await Probe(right,"pull","denied");'+code[index:])
