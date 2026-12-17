from cctv_adapter import configuration
import pytest


def test_adapter_restricts_destination():
    config = dict(CCTV_ADAPTER_ID="TEST", CCTV_ADAPTER_SECRET="x"*40,
                  CCTV_WEB_ORIGIN="https://example.invalid",
                  CCTV_RTSP_URL="rtsp://192.168.1.2/stream",
                  CCTV_ALLOWED_ENDPOINT="192.168.1.2:554",
                  CCTV_EGRESS_RESTRICTED="yes")
    assert configuration(config)[1].endswith("/adapter/TEST/frame")
    for change in [dict(CCTV_EGRESS_RESTRICTED="no"),
                   dict(CCTV_ALLOWED_ENDPOINT="192.168.1.2:555"),
                   dict(CCTV_RTSP_URL="rtsp://169.254.169.254/"),
                   dict(CCTV_RTSP_URL="http://192.168.1.2/"),
                   dict(CCTV_RTSP_URL="rtsp://example.invalid/")]:
        with pytest.raises(ValueError):
            configuration({**config, **change})
