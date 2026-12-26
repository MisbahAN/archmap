from jinja2 import Environment, FileSystemLoader

env = Environment(loader=FileSystemLoader("templates"))


def confirmation(order):
    # builds the body of an email, nothing is served to a browser
    return env.get_template("confirmation.html").render(order=order)
