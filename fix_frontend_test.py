with open("packages/frontend/src/test/DashboardPage.test.tsx", "r") as f:
    content = f.read()

content = content.replace("Monitoring Dashboard", "MineGuard AI")

with open("packages/frontend/src/test/DashboardPage.test.tsx", "w") as f:
    f.write(content)
