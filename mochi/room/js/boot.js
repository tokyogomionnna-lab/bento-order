/* boot.js — へやの始まり（いちばん最後に読み込む） */
MochiWallet.on((s, why) => { if (why === 'load' || why === 'reject') pullWallet(why); });
pullWallet();
shareLook();       // お弁当画面のもっちーの着せかえが、へやと違っていたら（ほかの端末で着がえたなど）そろえる
enterRoom();
