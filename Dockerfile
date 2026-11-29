FROM node:22-alpine
WORKDIR /app
COPY src ./src
COPY server ./server
ENV PORT=8080 SONGS_DIR=/songs CONFIG_DIR=/config
EXPOSE 8080
# Unraid's "nobody:users", so notes written here can be edited by the Obsidian container too.
USER 99:100
CMD ["node", "server/server.js"]
