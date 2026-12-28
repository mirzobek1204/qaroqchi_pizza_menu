require("dotenv").config();
require("./services/devsms")
  .balance()
  .then((amount) => {
    if (amount === null) {
      console.error("DevSMS balance response unrecognized");
      process.exitCode = 1;
    } else console.log("DevSMS balance verified (UZS)", amount);
  })
  .catch((err) => {
    console.error(
      "DevSMS balance unavailable",
      err.status || err.cause?.code || err.name,
    );
    process.exitCode = 1;
  });
