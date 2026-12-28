from fastapi import APIRouter, WebSocket, WebSocketDisconnect

ws_router = APIRouter(tags=["WebSocket"])

@ws_router.websocket("/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    """
    WebSocket gateway stub for P0.
    Accepts the connection and immediately closes with 1000 (normal closure).
    Full real-time broadcast activates in P9.
    """
    await websocket.accept()
    await websocket.send_json({"event": "CONNECTED", "message": "ConveyorGuard WS stub (activates in P9)"})
    await websocket.close(code=1000)
