from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
# Local-only artwork preview; sample times are fixtures, not live prayer data.
root=Path(__file__).resolve().parents[2]
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(root),**kwargs)
 def do_GET(self):
  if self.path.startswith('/store-demo.html'):
   scene=self.path.rsplit('=',1)[-1]
   body=(root/'index.html').read_text()
   body=re.sub(r'  <script src="(?:prayer-utils|script)\.js" defer></script>\n','',body)
   body=body.replace('href="popup.css"','href="/popup.css"').replace('src="icons/','src="/icons/')
   body=body.replace('aria-busy="true"','aria-busy="false"').replace('Finding your location…','Edmonton').replace('Your daily prayer companion</p>','Canada · Device location</p>')
   body=body.replace('<h2 id="next-name">—</h2>','<h2 id="next-name">Maghrib</h2>').replace('<p id="next-time">—</p>','<p id="next-time">4:18 PM</p>').replace('Getting your prayer times…','In 1h 43m · time to reconnect')
   body=body.replace('<time id="today-date"></time>','<time id="today-date">Dec 19</time>')
   for key,value in {'fajr':'6:32 AM','sunrise':'8:46 AM','dhuhr':'12:33 PM','asr':'2:07 PM','maghrib':'4:18 PM','isha':'6:02 PM'}.items():body=body.replace(f'<time id="{key}">—</time>',f'<time id="{key}">{value}</time>')
   body=body.replace('class="prayer-row" data-prayer="Maghrib"','class="prayer-row is-next" data-prayer="Maghrib"').replace('<option value="2">','<option value="2" selected>')
   if scene=='2':
    body=body.replace('class="location-form" hidden','class="location-form"').replace('id="city-input"','value="Edmonton" id="city-input"').replace('id="country-input"','value="Canada" id="country-input"')
    body=body.replace('</head>','<style>.schedule,.preferences,footer{display:none}body{overflow:hidden}.popup{padding-bottom:18px}.next-card{margin-bottom:0}</style></head>')
   body=body.replace('</head>','<style>html,body{scrollbar-width:none}body{overflow:hidden}</style></head>')
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(body.encode())
  else:super().do_GET()
ThreadingHTTPServer(('127.0.0.1',8766),Handler).serve_forever()
