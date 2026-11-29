FROM node:22-alpine
WORKDIR /app
COPY src ./src
COPY server ./server
ENV PORT=8080 SONGS_DIR=/songs CONFIG_DIR=/config
EXPOSE 8080
# Unraid's "nobody:users", so notes written here can be edited by the Obsidian container too.
USER 99:100
# Unhealthy means a folder mapping or owner is wrong; the container log says which.
HEALTHCHECK --interval=60s --timeout=5s --start-period=5s CMD wget -qO /dev/null http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "server/server.js"]
