const client = require("./client");

async function init() {
    // await client.setnx("msg:4", "Hi from Node hello");
    // client.expire("msg:3", 10);
    const result = await client.get("msg:3");
    console.log("result -> ", result);

}

init();