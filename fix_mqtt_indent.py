with open("packages/device_adapter/consumer.py", "r") as f:
    lines = f.readlines()

out = []
cv_method = []
in_cv = False
for line in lines:
    if line.startswith("    def handle_cv_telemetry"):
        in_cv = True
        cv_method.append(line)
        continue
    if in_cv:
        if line.strip() == "":
            cv_method.append(line)
        elif line.startswith("    ") or line.startswith("\t"):
            cv_method.append(line)
        else:
            in_cv = False
            out.append(line)
    elif line.startswith("mqtt_consumer = MQTTConsumer()"):
        # Insert CV method before this
        out.extend(cv_method)
        out.append(line)
    else:
        out.append(line)

with open("packages/device_adapter/consumer.py", "w") as f:
    f.write("".join(out))
