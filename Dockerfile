FROM nginx:alpine

# Remove default site config and apply Cloud Run-friendly config (port 8080)
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/colour-code.conf

COPY index.html manifest.webmanifest sw.js /usr/share/nginx/html/
COPY styles /usr/share/nginx/html/styles
COPY js /usr/share/nginx/html/js
COPY icons /usr/share/nginx/html/icons

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
