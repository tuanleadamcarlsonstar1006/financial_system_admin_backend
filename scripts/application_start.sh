#!/bin/bash

#give permission for everything in the source directory
sudo chmod -R 777 /home/ubuntu/looter-admin-backend

#navigate into our working directory where we have all our github files
cd /home/ubuntu/looter-admin-backend

#add npm and node to path
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # loads nvm
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"  # loads nvm bash_completion (node is in path now)

# npm install pm2 -g

#install node modules
nvm use 18.15.0

npm install

pm2 stop all

#start our node app in the background
pm2 start "npm run start > $HOME/app.out.log 2> $HOME/app.err.log < /dev/null"
