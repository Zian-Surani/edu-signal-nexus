from app.services.datasets import DatasetRegistry
from app.services.risk import train_risk_model


if __name__ == "__main__":
    bundle = train_risk_model(student_frame=DatasetRegistry().load_student_performance(), force=True)
    print({"status": "complete", "version": bundle.get("version"), "metrics": bundle.get("metrics")})
