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


def fields(*items):
    return envelope("WFDictionaryFieldValue", {"WFDictionaryFieldValueItems": list(items)})


def text_field(key, reference):
    return {"WFKey": text_token(key), "WFItemType": 0, "WFValue": text_token(reference)}


def id_for_action():
    return str(uuid.uuid4()).upper()


def conditional(reference, condition, body, otherwise=(), **comparison):
    group = id_for_action()
    markers = [
        action("conditional", GroupingIdentifier=group, WFControlFlowMode=0, WFCondition=condition,
               WFInput={"Type": "Variable", "Variable": attachment(reference)}, **comparison),
        *body,
    ]
    if otherwise:
        markers += [action("conditional", GroupingIdentifier=group, WFControlFlowMode=1), *otherwise]
    return markers + [action("conditional", GroupingIdentifier=group, WFControlFlowMode=2)]


def pairing_actions(shared_input):
    pairing, endpoint, code, response, config, token, config_text = [id_for_action() for _ in range(7)]
    details = output(pairing, "Dictionary")
    paired = output(response, "Contents of URL")
    return [
        action("detect.dictionary", WFInput=attachment(shared_input), UUID=pairing),
        get_value("pairingUrl", details, endpoint),
        get_value("code", details, code),
        *conditional(output(endpoint, "Dictionary Value"), 100, [
            action("alert", WFAlertActionTitle="连接当前画册？",
                   WFAlertActionMessage=text_token(output(endpoint, "Dictionary Value")), WFAlertActionCancelButtonShown=True),
            action("downloadurl", WFURL=text_token(output(endpoint, "Dictionary Value")), WFHTTPMethod="POST",
                   WFHTTPBodyType="JSON", WFJSONValues=fields(text_field("code", output(code, "Dictionary Value"))), UUID=response),
            action("detect.dictionary", WFInput=attachment(paired), UUID=config),
            get_value("token", output(config, "Dictionary"), token),
            *conditional(output(token, "Dictionary Value"), 100, [
                action("gettext", WFTextActionText=text_token(paired), UUID=config_text),
                action("documentpicker.save", WFInput=attachment(output(config_text, "Text")),
                       WFFileStorageService="iCloud Drive", WFAskWhereToSave=False,
                       WFFileDestinationPath="KidsPicQuickUpload.txt", WFSaveFileOverwrite=True),
                notification("画册已连接。现在可以从相册分享照片。"),
            ], [notification("连接失败。请回到画册后台重新连接。")]),
        ], [notification("请在画册后台点「连接当前画册」，或从相册分享一张照片。")]),
    ]


def upload_actions(images):
    config_file, config, url, token, jpeg, response, message = [id_for_action() for _ in range(7)]
    configured = output(config, "Dictionary")
    file = output(config_file, "File")
    return [
        action("documentpicker.open", WFFileStorageService="iCloud Drive", WFShowFilePicker=False,
               WFGetFilePath="KidsPicQuickUpload.txt", WFFileErrorIfNotFound=False, UUID=config_file),
        *conditional(file, 100, [
            action("detect.dictionary", WFInput=attachment(file), UUID=config),
            get_value("url", configured, url),
            get_value("token", configured, token),
            action("image.convert", WFInput=attachment(images), WFImageFormat="JPEG",
                   WFImagePreserveMetadata=False, WFImageCompressionQuality=0.86, UUID=jpeg),
            action("downloadurl", WFURL=text_token(output(url, "Dictionary Value")), WFHTTPMethod="POST",
                   WFHTTPBodyType="Form", WFFormValues=fields(
                       text_field("token", output(token, "Dictionary Value")),
                       {"WFKey": text_token("file"), "WFItemType": 5,
                        "WFValue": envelope("WFTokenAttachmentParameterState", attachment(output(jpeg, "Converted Image")))},
                   ), UUID=response),
            get_value("message", output(response, "Contents of URL"), message),
            notification(output(message, "Dictionary Value")),
        ], [notification("请先在画册后台点「连接当前画册」。")]),
    ]


def shortcut():
    images_id, count = id_for_action(), id_for_action()
    shared_input = {"Type": "ExtensionInput"}
    images = output(images_id, "Images")
    count_result = output(count, "Count")
    return {
        "WFWorkflowName": "画册快捷上传",
        "WFWorkflowClientVersion": "2605.0.4",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowIcon": {"WFWorkflowIconStartColor": 463140863, "WFWorkflowIconGlyphNumber": 59511},
        "WFWorkflowTypes": ["ActionExtension"],
        "WFWorkflowInputContentItemClasses": ["WFImageContentItem", "WFStringContentItem"],
        "WFWorkflowHasShortcutInputVariables": True,
        "WFWorkflowImportQuestions": [],
        "WFWorkflowActions": [
            action("detect.images", WFInput=attachment(shared_input), UUID=images_id),
            action("count", Input=attachment(images), WFCountType="Items", UUID=count),
            *conditional(count_result, 4, upload_actions(images), [
                *conditional(count_result, 4, pairing_actions(shared_input),
                             [notification("请从相册分享一张照片。")], WFNumberValue=0),
            ], WFNumberValue=1),
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.write_bytes(plistlib.dumps(shortcut(), fmt=plistlib.FMT_BINARY))
