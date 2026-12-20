FROM python:3.12-slim
WORKDIR /opt/studydeck
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN useradd --create-home studio && mkdir /data && chown studio /data
COPY app.py .
COPY services services
COPY static static
COPY templates templates
USER studio
ENV HOST=0.0.0.0 STUDYDECK_DATA=/data PYTHONDONTWRITEBYTECODE=1
EXPOSE 5000
VOLUME ["/data"]
CMD ["python","app.py"]
