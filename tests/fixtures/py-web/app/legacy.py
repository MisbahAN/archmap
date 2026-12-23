from flask import Blueprint, Flask
from flask_login import login_required

bp = Blueprint("legacy", __name__, url_prefix="/legacy")
app = Flask(__name__)


@bp.route("/users/<int:user_id>", methods=["GET", "POST"])
@login_required
def user(user_id):
    return ""


@app.get("/ping")
def ping():
    return "pong"
