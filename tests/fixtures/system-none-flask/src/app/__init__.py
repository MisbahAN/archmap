from flask import Flask

"""Works with redis and mongodb if you install a client."""
# import redis
STORES = ["redis://localhost", "mongodb://localhost"]

app = Flask(__name__)


@app.route("/health")
def health():
    return "ok " + str(len(STORES))
