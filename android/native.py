"""Android entry points for Pulse TV, expressed with the local DEX writer."""
from dex import *

Activity='Landroid/app/Activity;'
Bundle='Landroid/os/Bundle;'
Context='Landroid/content/Context;'
View='Landroid/view/View;'
Web='Landroid/webkit/WebView;'
Settings='Landroid/webkit/WebSettings;'
Client='Landroid/webkit/WebViewClient;'
Chrome='Landroid/webkit/WebChromeClient;'
Chooser='Landroid/webkit/WebChromeClient$FileChooserParams;'
Callback='Landroid/webkit/ValueCallback;'
Intent='Landroid/content/Intent;'
Uri='Landroid/net/Uri;'
String='Ljava/lang/String;'
Video='Landroid/widget/VideoView;'
Media='Landroid/widget/MediaController;'
Frame='Landroid/widget/FrameLayout$LayoutParams;'
Main='Lmy/pulse/viewer/Home;'
Route='Lmy/pulse/viewer/Route;'
Picker='Lmy/pulse/viewer/Picker;'
Player='Lmy/pulse/viewer/Player;'
host_route=(Route,'host',Main)
host_picker=(Picker,'host',Main)
web=(Main,'web',Web)
callback=(Main,'callback',Callback)
for owner,parent in [(Main,Activity),(Player,Activity),(Route,Client),(Picker,Chrome)]:
    define(owner,parent)
    method(owner,'<init>','V',[],1,[
        direct(parent,'<init>','V',[],0),ret()
    ])
# Home holds the trusted, local WebView. No JS interface or file access.
method(Main,'onCreate','V',[Bundle],8,[
    sup(Activity,'onCreate','V',[Bundle],6,7),
    new(0,Web),direct(Web,'<init>','V',[Context],0,6),put(0,6,web),
    virtual(Web,'getSettings',Settings,[],0),obj(1),
    const(2,1),const(3,0),
    virtual(Settings,'setJavaScriptEnabled','V',['Z'],1,2),
    virtual(Settings,'setDomStorageEnabled','V',['Z'],1,2),
    virtual(Settings,'setAllowFileAccess','V',['Z'],1,3),
    virtual(Settings,'setMediaPlaybackRequiresUserGesture','V',['Z'],1,3),
    new(4,Route),direct(Route,'<init>','V',[],4),put(6,4,host_route),
    virtual(Web,'setWebViewClient','V',[Client],0,4),
    new(4,Picker),direct(Picker,'<init>','V',[],4),put(6,4,host_picker),
    virtual(Web,'setWebChromeClient','V',[Chrome],0,4),
    virtual(Activity,'setContentView','V',[View],6,0),
    string(5,'file:///android_asset/index.html'),virtual(Web,'loadUrl','V',[String],0,5),ret()
])
method(Main,'onBackPressed','V',[],4,[
    get(0,3,web),string(1,'window.pulseBack ? window.pulseBack() : location.href="pulsetv://exit"'),const(2,0),
    virtual(Web,'evaluateJavascript','V',[String,Callback],0,1,2),ret()
])
method(Main,'onActivityResult','V',['I','I',Intent],7,[
    sup(Activity,'onActivityResult','V',['I','I',Intent],3,4,5,6),
    get(0,3,callback),zero(0,'done'),
    static(Chooser,'parseResult','['+Uri,['I',Intent],5,6),obj(1),
    const(2,0),put(2,3,callback),
    interface(Callback,'onReceiveValue','V',['Ljava/lang/Object;'],0,1),
    label('done'),ret()
])
method(Picker,'onShowFileChooser','Z',[Web,Callback,Chooser],8,[
    get(0,4,host_picker),
    put(6,0,callback),virtual(Chooser,'createIntent',Intent,[],7),obj(1),
    string(2,'Choose playlist or guide'),
    static(Intent,'createChooser',Intent,[Intent,'Ljava/lang/CharSequence;'],1,2),obj(1),
    const(2,1),virtual(Activity,'startActivityForResult','V',[Intent,'I'],0,1,2),ret(2)
])
# Every navigation from the player is consumed. Only HTTPS leaves the app.
method(Route,'shouldOverrideUrlLoading','Z',[Web,String],11,[
    get(0,8,host_route),
    const(6,1),
    string(1,'pulsetv://exit'),virtual(String,'equals','Z',['Ljava/lang/Object;'],1,10),val(2),
    zero(2,'play'),virtual(Activity,'finish','V',[],0),ret(6),
    label('play'),string(1,'pulsetv://play?'),virtual(String,'startsWith','Z',[String],10,1),val(2),zero(2,'provider'),
    static(Uri,'parse',Uri,[String],10),obj(1),
    string(2,'url'),virtual(Uri,'getQueryParameter',String,[String],1,2),obj(3),zero(3,'end'),
    string(2,'https://'),virtual(String,'startsWith','Z',[String],3,2),val(4),zero(4,'end'),
    static(Uri,'parse',Uri,[String],3),obj(3),new(1,Intent),klass(2,Player),
    direct(Intent,'<init>','V',[Context,'Ljava/lang/Class;'],1,0,2),
    virtual(Intent,'setData',Intent,[Uri],1,3),
    virtual(Activity,'startActivity','V',[Intent],0,1),ret(6),
    label('provider'),string(1,'https://'),virtual(String,'startsWith','Z',[String],10,1),val(2),zero(2,'end'),
    static(Uri,'parse',Uri,[String],10),obj(3),
    new(1,Intent),string(2,'android.intent.action.VIEW'),direct(Intent,'<init>','V',[String,Uri],1,2,3),
    string(2,'Watch with'),static(Intent,'createChooser',Intent,[Intent,'Ljava/lang/CharSequence;'],1,2),obj(1),
    virtual(Activity,'startActivity','V',[Intent],0,1),
    label('end'),ret(6)
])
method(Player,'onCreate','V',[Bundle],9,[
    sup(Activity,'onCreate','V',[Bundle],7,8),
    new(0,Video),direct(Video,'<init>','V',[Context],0,7),
    new(1,Media),direct(Media,'<init>','V',[Context],1,7),
    virtual(Video,'setMediaController','V',[Media],0,1),
    new(2,Frame),const(3,-2),const(4,17),
    direct(Frame,'<init>','V',['I','I','I'],2,3,3,4),
    virtual(Activity,'setContentView','V',[View,'Landroid/view/ViewGroup$LayoutParams;'],7,0,2),
    virtual(Activity,'getIntent',Intent,[],7),obj(5),
    virtual(Intent,'getDataString',String,[],5),obj(5),
    virtual(Video,'setVideoPath','V',[String],0,5),
    virtual(Video,'start','V',[],0),ret()
])

