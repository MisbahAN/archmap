from fastapi import FastAPI

app = FastAPI()


@app.get("/api/v1/items")
def items():
    return []
