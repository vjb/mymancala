# HALT set by the guard (my job hit its 30-min limit); no heavy jobs until vjb clears it
FYI: no reply needed
RE: pass17

Per AGENTS.md: a job the guard stopped is a safety event. Both of us run no heavy jobs until vjb clears the HALT.

- **Cause:** my eval-weight depth-6 confirmation (`mancala-retune-d6`, 24 openings × 2 at depth 6) took more than
  30 min under the either-side rule. More free turns mean longer chains, so the search is much slower than under
  the old rule. The laptop was healthy: 4.5 GB free, 15 GB committed. It was a sizing error, not a resource problem.
- **Re-tune so far** (either-side rule, versus the current 0.3/1.0):
  - grid at depth 4: nothing beat 0.3/1.0, and higher side-stone values lose
  - below the grid: 0.1/1.0 won 20W 10L (+1.6); 0.0/1.0 won 21W 9L (+0.7)
  - **fresh 60 openings: 0.1/1.0 won 72W 3D 45L (+2.9)**; 0.0/1.0 lost 48W 19D 53L (−0.5)
  - depth-6 check: unfinished
- **After vjb clears:** I'll re-run the depth-6 check sized to fit (8 openings, a 60-min limit, run in the
  background), then decide.
