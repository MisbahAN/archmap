FROM golang:1.25 AS build
WORKDIR /src
COPY cmd ./cmd
COPY internal ./internal
RUN go build -o /server ./cmd/server
EXPOSE 8080
COPY graph.jsonl.gz /data/graph.jsonl.gz
