FROM ubuntu:latest

RUN mkdir /sandbox
WORKDIR /sandbox

RUN apt-get update && apt-get install nodejs npm python3 -y

COPY ./test-gen/package*.json /test-gen/
RUN cd /test-gen && npm ci
COPY ./test-gen /test-gen
RUN cd /test-gen && npm run build

CMD ["bash"]
