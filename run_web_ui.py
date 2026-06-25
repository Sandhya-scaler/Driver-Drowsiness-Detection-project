import os
import sys
import socket
import webbrowser
from http.server import SimpleHTTPRequestHandler
from socketserver import TCPServer

# Define the directory containing the web dashboard files
WEB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'web-ui')

class CustomHTTPRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        # Serve files specifically from the 'web-ui' folder
        super().__init__(*args, directory=WEB_DIR, **kwargs)

def find_free_port(start_port=8000):
    """Finds an open port starting from start_port."""
    port = start_port
    while port < 9000:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(('localhost', port))
                return port
            except socket.error:
                port += 1
    return None

def main():
    if not os.path.exists(WEB_DIR):
        print(f"Error: The directory '{WEB_DIR}' was not found.")
        sys.exit(1)
        
    port = find_free_port(8000)
    if not port:
        print("Error: Could not find an open network port.")
        sys.exit(1)
        
    url = f"http://localhost:{port}/"
    
    # Configure TCPServer to reuse the socket address immediately on restart
    TCPServer.allow_reuse_address = True
    
    try:
        with TCPServer(('localhost', port), CustomHTTPRequestHandler) as httpd:
            print("==================================================")
            print("      GuardianEye - Driver Safety Dashboard       ")
            print("==================================================")
            print(f"  Web UI Server is running at: {url}")
            print("  Files are being served locally from: /web-ui")
            print("  Press Ctrl+C to shutdown the server gracefully.")
            print("==================================================")
            
            # Automatically launch default browser to the app URL
            webbrowser.open(url)
            
            # Start serving requests
            httpd.serve_forever()
            
    except KeyboardInterrupt:
        print("\n[Server Shutdown] GuardianEye web server stopped. Goodbye!")
    except Exception as e:
        print(f"\n[Server Error] {e}")

if __name__ == '__main__':
    main()
