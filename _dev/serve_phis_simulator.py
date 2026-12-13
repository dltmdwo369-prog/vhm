"""Opt-in loopback development server. Serves an allowlist, never the app or user data."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
ASSETS = {
    '/phis-simulator/assets/v8.js': (ROOT / '_dev/phis-simulator/v8.js', 'text/javascript; charset=utf-8'),
    '/phis-simulator/assets/simulator.js': (ROOT / '_dev/phis-simulator/simulator.js', 'text/javascript; charset=utf-8'),
    '/phis-simulator/assets/simulator.css': (ROOT / '_dev/phis-simulator/simulator.css', 'text/css; charset=utf-8'),
    '/phis-simulator/assets/theme.css': (ROOT / 'ui-source/theme-v2.css', 'text/css; charset=utf-8'),
}
CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"


class Handler(BaseHTTPRequestHandler):
    server_version = 'VHMDevelopment'
    sys_version = ''

    def log_message(self, *_):
        pass  # Do not log URLs, inputs, cookies or request bodies.

    def send(self, status, body=b'', mime='text/plain; charset=utf-8'):
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', CSP)
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('X-VHM-Development', 'phis-simulator-v1')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def permitted(self):
        port = self.server.server_port
        allowed = {f'127.0.0.1:{port}', f'localhost:{port}'}
        if self.headers.get('Host', '').lower() not in allowed:
            return False
        origin = self.headers.get('Origin')
        if origin and origin not in {f'http://{host}' for host in allowed}:
            return False
        if self.headers.get('Sec-Fetch-Site', '') == 'cross-site':
            return self.headers.get('Sec-Fetch-Mode') == 'navigate' and self.headers.get('Sec-Fetch-Dest') == 'document'
        return True

    def do_GET(self):
        if not self.permitted():
            return self.send(403, b'Loopback development access only.')
        path = urlsplit(self.path)
        if path.query or path.fragment:
            return self.send(404, b'Not found.')
        if path.path in {'/phis-simulator', '/phis-simulator/', '/phis-simulator/v8'}:
            source = (ROOT / '_dev/phis-simulator/index.html').read_text(encoding='utf-8')
            if path.path.endswith('/v8'):
                source = source.replace('</body>', '<script defer src="/phis-simulator/assets/v8.js"></script></body>')
            body = source.replace('__VHM_DEVELOPMENT_ONLY__', 'enabled-by-local-development-server').encode('utf-8')
            return self.send(200, body, 'text/html; charset=utf-8')
        if path.path in ASSETS:
            file, mime = ASSETS[path.path]
            return self.send(200, file.read_bytes(), mime)
        return self.send(404, b'Not found.')

    do_HEAD = do_GET

    def do_POST(self):
        self.close_connection = True
        self.send(405, b'This simulator has no write API.')

    do_PUT = do_DELETE = do_PATCH = do_OPTIONS = do_POST


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--development', action='store_true', help='Explicit opt-in; required.')
    parser.add_argument('--port', type=int, default=8787)
    args = parser.parse_args()
    if not args.development:
        parser.error('Development use only: pass --development.')
    if not 0 <= args.port <= 65535:
        parser.error('Port must be between 0 and 65535.')
    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    print(f'PHIS_SIMULATOR_URL=http://127.0.0.1:{server.server_port}/phis-simulator', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
