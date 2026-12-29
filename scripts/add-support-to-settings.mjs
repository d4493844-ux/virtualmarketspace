// Adds a "Support Desk" card to Settings for support staff and admins. Safe to run twice.
import fs from 'node:fs';
const f = 'src/pages/SettingsPage.tsx';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('Open Support Desk')) { console.log('Already applied.'); process.exit(0); }
const anchor = '{/* Admin */}';
if (!s.includes(anchor)) { console.error('Could not patch: admin block marker not found. Tell Claude.'); process.exit(1); }
const card = `{/* Support staff */}
        {(user?.is_admin || (user as any)?.is_support) && (
          <div className="mx-4">
            <button
              onClick={() => navigate('/support')}
              className="w-full card p-4 flex items-center gap-4 animate-slide-up"
              style={{ border: '1.5px solid rgba(45, 212, 191, 0.45)' }}
            >
              <div className="icon-container" style={{ background: 'linear-gradient(135deg, #14b8a6, #0f766e)' }}>
                <HelpCircle className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 text-left">
                <p className="font-bold text-[15px]" style={{ color: '#14b8a6' }}>Open Support Desk</p>
                <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>Answer customer chats and take over from the AI</p>
              </div>
              <ChevronRight className="w-4 h-4" style={{ color: '#14b8a6' }} />
            </button>
          </div>
        )}

        `;
s = s.replace(anchor, card + anchor);
fs.writeFileSync(f, s);
console.log('Support Desk card added to Settings.');
