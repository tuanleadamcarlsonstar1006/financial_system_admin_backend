#!/bin/bash

#download node and npm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.34.0/install.sh | bash
. ~/.nvm/nvm.sh
nvm install 18.15.0

npm install pm2 -g

#create our working directory if it doesnt exist
DIR="/home/ubuntu/looter-admin-backend"
if [ -d "$DIR" ]; then
  echo "${DIR} exists"
else
  echo "Creating ${DIR} directory"
  mkdir ${DIR}
fi

#grant permission to cert and privkey
sudo chown ubuntu -R /etc/letsencrypt
