from playwright.sync_api import sync_playwright
from pathlib import Path
import base64
def start(s):
 b=s.chromium.launch(executable_path=__import__('os').getenv('STUDIO_CHROME','/tmp/studiochrome' if Path('/tmp/studiochrome').exists() else None),args=['--no-sandbox','--disable-gpu'])
 t=b.new_page(viewport={'width':1480,'height':940});t.on('pageerror',lambda e: print('ERRO',str(e)[:170]));t.set_default_timeout(7000)
 return t
