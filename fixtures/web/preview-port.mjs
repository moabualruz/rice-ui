export function previewPort(pid) {
  const port = 4179 + (pid % 200);
  return port >= 4190 ? port + 1 : port;
}
