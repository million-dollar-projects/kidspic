"""Build the unsigned template. Sign the result with macOS `shortcuts sign`."""
import argparse
import plistlib
import uuid
from pathlib import Path


def action(name, **parameters):
    return {
        "WFWorkflowActionIdentifier": f"is.workflow.actions.{name}",
        "WFWorkflowActionParameters": parameters,
    }


def output(action_id, name):
    return {"Type": "ActionOutput", "OutputUUID": action_id, "OutputName": name}


def envelope(kind, value):
    return {"WFSerializationType": kind, "Value": value}


def attachment(reference):
    return envelope("WFTextTokenAttachment", reference)


def text_token(value):
    if isinstance(value, str):
        return envelope("WFTextTokenString", {"string": value})
    return envelope("WFTextTokenString", {
        "string": "\ufffc",
        "attachmentsByRange": {"{0, 1}": value},
    })


def get_value(key, source, result_id):
    return action("getvalueforkey", WFDictionaryKey=key, WFInput=attachment(source),
                  WFGetDictionaryValueType="Value", UUID=result_id)


def notification(message):
    return action("notification", WFNotificationActionTitle="上传到画册",
                  WFNotificationActionBody=text_token(message), WFNotificationActionSound=False)


def shortcut():
    config_text, config, url, token, count, branch, jpeg, response, message = [
        str(uuid.uuid4()).upper() for _ in range(9)
    ]
    configured = output(config, "Dictionary")
    shared_images = {"Type": "ExtensionInput"}
    form = envelope("WFDictionaryFieldValue", {
        "WFDictionaryFieldValueItems": [
            {"WFKey": text_token("token"), "WFItemType": 0,
             "WFValue": text_token(output(token, "Dictionary Value"))},
            {"WFKey": text_token("file"), "WFItemType": 5,
             "WFValue": envelope("WFTokenAttachmentParameterState", attachment(output(jpeg, "Converted Image")))},
        ],
    })
    return {
        "WFWorkflowName": "上传到画册",
        "WFWorkflowClientVersion": "2605.0.4",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowIcon": {"WFWorkflowIconStartColor": 463140863, "WFWorkflowIconGlyphNumber": 59511},
        "WFWorkflowTypes": ["ActionExtension"],
        "WFWorkflowInputContentItemClasses": ["WFImageContentItem"],
        "WFWorkflowHasShortcutInputVariables": True,
        "WFWorkflowImportQuestions": [{
            "ActionIndex": 0,
            "Category": "Parameter",
            "ParameterKey": "WFTextActionText",
            "Text": "粘贴从画册后台复制的安装配置",
            "DefaultValue": "",
        }],
        "WFWorkflowActions": [
            action("gettext", WFTextActionText="", UUID=config_text),
            action("detect.dictionary", WFInput=attachment(output(config_text, "Text")), UUID=config),
            get_value("url", configured, url),
            get_value("token", configured, token),
            action("count", WFInput=attachment(shared_images), WFCountType="Items", UUID=count),
            action("conditional", GroupingIdentifier=branch, WFControlFlowMode=0, WFCondition=4,
                   WFInput={"Type": "Variable", "Variable": attachment(output(count, "Count"))}, WFNumberValue=1),
            action("image.convert", WFInput=attachment(shared_images), WFImageFormat="JPEG",
                   WFImagePreserveMetadata=False, WFImageCompressionQuality=0.86, UUID=jpeg),
            action("downloadurl", WFURL=text_token(output(url, "Dictionary Value")), WFHTTPMethod="POST",
                   WFHTTPBodyType="Form", WFFormValues=form, UUID=response),
            get_value("message", output(response, "Contents of URL"), message),
            notification(output(message, "Dictionary Value")),
            action("conditional", GroupingIdentifier=branch, WFControlFlowMode=1),
            notification("请从相册分享一张照片。"),
            action("conditional", GroupingIdentifier=branch, WFControlFlowMode=2),
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.write_bytes(plistlib.dumps(shortcut(), fmt=plistlib.FMT_BINARY))
