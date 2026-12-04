function createConnection(role, options = {}) {
    const {
        onMessage = () => {},
        onStatus = () => {},
        onOpen = () => {}
    } = options;

    let socket = null;
    let retryDelay = 1000;

    function send(message) {
        if (socket?.readyState !== WebSocket.OPEN) {
            return false;
        }

        try {
            socket.send(JSON.stringify(message));
            return true;
        } catch (error) {
            console.warn("Send failed:", error);
            return false;
        }
    }

    function connect() {
        onStatus("connecting");

        const protocol = location.protocol === "https:"
            ? "wss"
            : "ws";

        const url =
            `${protocol}://${location.host}/ws?role=${role}`;

        const ws = new WebSocket(url);

        socket = ws;

        ws.addEventListener("open", () => {
            console.log("WebSocket connected");

            retryDelay = 1000;

            onStatus("connected");
            onOpen(send);
        });

        ws.addEventListener("message", (event) => {
            try {
                onMessage(JSON.parse(event.data));
            } catch (error) {
                console.warn("Message error:", error);
            }
        });

        ws.addEventListener("close", () => {
            console.warn("WebSocket disconnected");

            onStatus("disconnected");

            const delay = retryDelay;

            retryDelay = Math.min(retryDelay * 2, 5000);

            setTimeout(connect, delay);
        });

        ws.addEventListener("error", () => {
            ws.close();
        });
    }

    connect();

    return { send };
}