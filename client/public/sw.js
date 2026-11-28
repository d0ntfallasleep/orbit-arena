self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open("orbit-icons-v1")
      .then((c) => c.addAll(["/icon-192.png", "/icon-512.png"])),
  ),
);
self.addEventListener("fetch", (event) => {
  if (
    event.request.method === "GET" &&
    ["/icon-192.png", "/icon-512.png"].includes(
      new URL(event.request.url).pathname,
    )
  )
    event.respondWith(
      caches.match(event.request).then((hit) => hit ?? fetch(event.request)),
    );
});
