"""Writes Corkboard's sign-in email templates for Supabase (Authentication > Emails > Templates).

Usage: python3 tools/make_emails.py supabase/emails
"""
import json, os, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else 'supabase/emails'

FONT = 'Arial,Helvetica,sans-serif'

def page(title, lede, button, note):
    return f'''<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title></head>
<body style="margin:0;padding:0;background:#d0b088;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#d0b088;">
<tr><td align="center" style="padding:28px 12px;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:460px;">
    <tr><td style="padding:0 6px 14px;font:bold 22px/1.2 {FONT};color:#22190f;letter-spacing:-.3px;"><span style="color:#c8302a;">&#9679;</span>&nbsp;Corkboard</td></tr>
    <tr><td style="background:#fffdf9;border-radius:14px;padding:28px 26px 26px;font:16px/1.55 {FONT};color:#22190f;box-shadow:0 12px 28px -14px rgba(60,38,16,.5);">
      <h1 style="margin:0 0 10px;font:bold 22px/1.25 {FONT};color:#22190f;">{title}</h1>
      <p style="margin:0 0 22px;">{lede}</p>
      <p style="margin:0 0 22px;"><a href="{{{{ .ConfirmationURL }}}}" style="display:inline-block;background:#c8302a;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 26px;border-radius:999px;">{button}</a></p>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#6b5844;">{note}</p>
    </td></tr>
  </table>
  <p style="margin:16px 0 0;font:12px/1.4 {FONT};color:#4a3928;"><a href="https://corkboard.games/" style="color:#4a3928;">corkboard.games</a></p>
</td></tr>
</table>
</body>
</html>
'''

IGNORE = 'If you didn&#8217;t ask for this email, you can just ignore it.'

TEMPLATES = {
    # Supabase's name for each template -> subject and body
    'magic-link': {
        'supabase': 'Magic Link',
        'subject': 'Your Corkboard sign-in link',
        'body': page('Sign in to Corkboard',
                     'Here&#8217;s your link to sign in to Corkboard. It only works once.',
                     'Sign in', IGNORE),
    },
    'confirm-signup': {
        'supabase': 'Confirm signup',
        'subject': 'Confirm your email for Corkboard',
        'body': page('Welcome to Corkboard',
                     'Confirm your email and you&#8217;re in. After that, your results are saved to your account, so you can play on any device.',
                     'Confirm and sign in', IGNORE),
    },
    'change-email': {
        'supabase': 'Change Email Address',
        'subject': 'Confirm your email for Corkboard',
        'body': page('Keep your Corkboard results',
                     'Confirm that you want to use {{ .NewEmail }} for your Corkboard account. Everything you&#8217;ve played so far stays with it.',
                     'Confirm email', IGNORE),
    },
}

os.makedirs(OUT, exist_ok=True)
for name, t in TEMPLATES.items():
    with open(os.path.join(OUT, name + '.html'), 'w') as f:
        f.write(t['body'])
with open(os.path.join(OUT, 'subjects.json'), 'w') as f:
    json.dump({t['supabase']: {'file': n + '.html', 'subject': t['subject']} for n, t in TEMPLATES.items()}, f, indent=2)
    f.write('\n')
print('wrote', len(TEMPLATES), 'templates to', OUT)
