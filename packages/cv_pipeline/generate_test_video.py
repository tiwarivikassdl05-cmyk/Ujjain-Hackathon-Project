import cv2
import numpy as np
import os

def generate_synthetic_video(output_path, frames=100, fps=20):
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    out = cv2.VideoWriter(output_path, fourcc, fps, (640, 480))
    
    for i in range(frames):
        # Create a basic frame that changes slightly
        frame = np.full((480, 640, 3), 100, dtype=np.uint8)
        # Draw a moving "vehicle" square
        x = (i * 5) % 640
        cv2.rectangle(frame, (x, 200), (x+50, 250), (255, 0, 0), -1)
        out.write(frame)
        
    out.release()
    print(f"Synthetic video generated at {output_path}")

if __name__ == "__main__":
    generate_synthetic_video(os.path.join(os.path.dirname(__file__), "test_benchmark.mp4"))
