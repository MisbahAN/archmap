from flask import Flask, render_template, request
from redis import Redis

app = Flask(__name__)


def get_redis():
    return Redis(host="redis", db=0)


@app.route("/", methods=["POST", "GET"])
def hello():
    if request.method == "POST":
        get_redis().rpush("votes", request.form["vote"])
    return render_template("index.html")
