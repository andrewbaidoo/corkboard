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
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#ffffff;">
<tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;">
    <tr><td style="background:#ffc800;padding:26px 26px 28px;font:17px/1.5 {FONT};color:#000000;">
      <p style="margin:0 0 34px;font:bold 17px/1.2 {FONT};color:#000000;">Corkboard</p>
      <h1 style="margin:0 0 12px;font:bold 34px/1.05 {FONT};letter-spacing:-1px;color:#000000;">{title}</h1>
      <p style="margin:0 0 26px;">{lede}</p>
      <p style="margin:0;"><a href="{{{{ .ConfirmationURL }}}}" style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:4px;">{button}</a></p>
    </td></tr>
    <tr><td style="padding:16px 26px 0;font:14px/1.5 {FONT};color:#444444;">{note} <a href="https://corkboard.games/" style="color:#444444;">corkboard.games</a></td></tr>
  </table>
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
