// src/components/MapView.js
import { useNavigate } from "react-router-dom";

const MapView = () => {
  const navigate = useNavigate();

  // temp marker centered on the map just to test
  const buildings = [{ id: 1, x: 50, y: 50, name: "Compound" }];

  return (
    <div style={{ position: "relative", width: "100%", height: "100vh" }}>
      <div style={{ position: "relative", width: "100%" }}>
        <img src="/map-image.png" alt="Map" style={{ width: "100%", height: "auto" }} />
        {buildings.map((b) => (
          <div
            key={b.id}
            onClick={() => navigate("/compound")} // ← no state needed
            style={{
              position: "absolute",
              top: `${b.y}%`,
              left: `${b.x}%`,
              width: 30,
              height: 30,
              background: "red",
              borderRadius: "50%",
              transform: "translate(-50%, -50%)",
              cursor: "pointer",
            }}
          />
        ))}
      </div>
    </div>
  );
};

export default MapView;
