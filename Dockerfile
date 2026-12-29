FROM nginx:alpine
COPY index.html /usr/share/nginx/html/index.html
COPY assets/ /usr/share/nginx/html/assets/
COPY audio/ /usr/share/nginx/html/audio/
COPY booking/ /usr/share/nginx/html/booking/
EXPOSE 80
