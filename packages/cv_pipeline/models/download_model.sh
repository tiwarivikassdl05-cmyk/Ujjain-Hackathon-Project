#!/bin/bash
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
MODEL_FILE="$DIR/MobileNetSSD_deploy.caffemodel"
URL="https://github.com/chuanqi305/MobileNet-SSD/raw/master/mobilenet_iter_73000.caffemodel"

echo "Downloading MobileNetSSD_deploy.caffemodel (23 MB)..."
curl -L -f -o "$MODEL_FILE" "$URL"
echo "Download complete."
