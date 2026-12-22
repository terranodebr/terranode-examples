FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# "docker run ... integracao preparar" roda o arquivo preparar.py.
ENTRYPOINT ["python", "-m"]
