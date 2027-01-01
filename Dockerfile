FROM node:22-alpine
WORKDIR /app
COPY package.json engine.js server.js index.html app.js styles.css ./
COPY tests ./tests
ENV PORT=8000 EVIDENCE_DB=/data/evidence-desk.db
RUN mkdir -p /data && adduser -D app && chown -R app /app /data
USER app
EXPOSE 8000
CMD ["node","server.js"]
