FROM ubuntu:latest

RUN mkdir /sandbox
WORKDIR /sandbox

RUN apt-get update && apt-get install nodejs npm python3 -y

CMD ["bash"]
