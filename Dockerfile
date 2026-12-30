FROM nginxinc/nginx-unprivileged:alpine

COPY --chown=101:101 nginx.conf /etc/nginx/conf.d/default.conf
COPY --chown=101:101 index.html manifest.webmanifest sw.js /usr/share/nginx/html/
COPY --chown=101:101 styles /usr/share/nginx/html/styles
COPY --chown=101:101 js /usr/share/nginx/html/js
COPY --chown=101:101 icons /usr/share/nginx/html/icons

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
